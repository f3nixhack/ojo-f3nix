package com.f3nix.ojo.ads

import android.app.Activity
import android.content.Context
import android.util.Log
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.f3nix.ojo.BuildConfig
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.appopen.AppOpenAd
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Policy-compliant 4-format Google AdMob + UMP manager for Ojo F3nix Android:
 *  - BuildConfig.DEBUG => 100% Official Google TEST App ID & Ad Unit IDs (safe on personal phone)
 *  - Release AAB       => Real FenixGames AdMob IDs injected from android/admob.properties
 *  - Anchored Adaptive Banner lives strictly BELOW the WebView container (zero overlap with 3D globe)
 *  - App Open Ad on branded Splash from 2nd launch onward (15-min cooldown, max 3.5s wait)
 *  - Interstitial Ad with Smart Lazy Preload on natural modal closes (6-min cooldown, 3-min global gap)
 *  - Rewarded Ad opt-in: hides bottom banner for 2 hours
 */
object AdManager {

    private const val TAG = "OjoF3nixAds"
    private const val PREFS_NAME = "ojo_f3nix_ads_prefs"
    private const val KEY_LAUNCH_COUNT = "launch_count"
    private const val KEY_LAST_APP_OPEN_MS = "last_app_open_ms"
    private const val KEY_LAST_INTERSTITIAL_MS = "last_interstitial_ms"
    private const val KEY_LAST_ANY_FULLSCREEN_MS = "last_any_fullscreen_ms"
    private const val KEY_AD_FREE_UNTIL_MS = "ad_free_until_ms"
    private const val GOOGLE_TEST_PREFIX = "ca-app-pub-3940256099942544/"

    const val ADS_ENABLED: Boolean = true
    const val BANNER_ENABLED: Boolean = true
    const val APP_OPEN_ENABLED: Boolean = true
    const val INTERSTITIAL_ENABLED: Boolean = true
    const val REWARDED_ENABLED: Boolean = true

    const val APP_OPEN_COOLDOWN_MS: Long = 15L * 60L * 1000L
    const val INTERSTITIAL_COOLDOWN_MS: Long = 6L * 60L * 1000L
    const val GLOBAL_FULLSCREEN_GAP_MS: Long = 3L * 60L * 1000L
    const val SPLASH_AD_MAX_WAIT_MS: Long = 3_500L
    const val REWARDED_AD_FREE_MS: Long = 120L * 60L * 1000L // 2 hours
    private const val APP_OPEN_EXPIRY_MS: Long = 4L * 60L * 60L * 1000L

    val BANNER_UNIT_ID: String get() = BuildConfig.ADMOB_BANNER_UNIT_ID
    val APP_OPEN_UNIT_ID: String get() = BuildConfig.ADMOB_APP_OPEN_UNIT_ID
    val INTERSTITIAL_UNIT_ID: String get() = BuildConfig.ADMOB_INTERSTITIAL_UNIT_ID
    val REWARDED_UNIT_ID: String get() = BuildConfig.ADMOB_REWARDED_UNIT_ID

    enum class AppOpenLoadState { IDLE, LOADING, READY, FAILED }

    @Volatile
    private var initialized = false

    @Volatile
    private var isShowingFullScreenAd = false

    private val _adsReady = MutableStateFlow(false)
    val adsReady: StateFlow<Boolean> = _adsReady.asStateFlow()

    private val _bannersAllowed = MutableStateFlow(false)
    val bannersAllowed: StateFlow<Boolean> = _bannersAllowed.asStateFlow()

    private val _privacyOptionsRequired = MutableStateFlow(false)
    val privacyOptionsRequired: StateFlow<Boolean> = _privacyOptionsRequired.asStateFlow()

    private val _adFreeUntilMs = MutableStateFlow(0L)
    val adFreeUntilMs: StateFlow<Long> = _adFreeUntilMs.asStateFlow()

    private var appOpenAd: AppOpenAd? = null
    private var appOpenLoadedAtMs: Long = 0L
    private var isLoadingAppOpen = false
    private val _appOpenLoadState = MutableStateFlow(AppOpenLoadState.IDLE)
    val appOpenLoadState: StateFlow<AppOpenLoadState> = _appOpenLoadState.asStateFlow()

    private var interstitialAd: InterstitialAd? = null
    private var isLoadingInterstitial = false

    private var rewardedAd: RewardedAd? = null
    private var isLoadingRewarded = false

    private fun isUsingTestIds(): Boolean = BANNER_UNIT_ID.startsWith(GOOGLE_TEST_PREFIX)

    fun setBannersAllowed(allowed: Boolean) {
        _bannersAllowed.value = allowed
    }

    fun onAppLaunch(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val count = prefs.getInt(KEY_LAUNCH_COUNT, 0) + 1
        prefs.edit().putInt(KEY_LAUNCH_COUNT, count).apply()
        _adFreeUntilMs.value = prefs.getLong(KEY_AD_FREE_UNTIL_MS, 0L)
    }

    fun getLaunchCount(context: Context): Int =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getInt(KEY_LAUNCH_COUNT, 0)

    fun getAdFreeMinutesRemaining(context: Context): Int {
        val until = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getLong(KEY_AD_FREE_UNTIL_MS, 0L)
        _adFreeUntilMs.value = until
        val diffMs = until - System.currentTimeMillis()
        if (diffMs <= 0L) return 0
        return ((diffMs + 59_999L) / 60_000L).toInt()
    }

    fun isEligibleForColdStartAppOpen(context: Context): Boolean {
        if (!ADS_ENABLED || !APP_OPEN_ENABLED) return false
        if (getLaunchCount(context) < 2) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val lastOpen = prefs.getLong(KEY_LAST_APP_OPEN_MS, 0L)
        val lastAny = prefs.getLong(KEY_LAST_ANY_FULLSCREEN_MS, 0L)
        return (now - lastOpen) >= APP_OPEN_COOLDOWN_MS && (now - lastAny) >= GLOBAL_FULLSCREEN_GAP_MS
    }

    fun requestConsentAndInitialize(
        activity: Activity,
        allowColdStartAppOpen: Boolean = true,
        onReady: () -> Unit = {}
    ) {
        if (!ADS_ENABLED) {
            _adsReady.value = false
            onReady()
            return
        }
        val params = ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(false)
            .build()
        val consentInfo = UserMessagingPlatform.getConsentInformation(activity)
        consentInfo.requestConsentInfoUpdate(
            activity,
            params,
            {
                UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) {
                    updatePrivacyFlag(consentInfo)
                    if (consentInfo.canRequestAds()) {
                        initializeMobileAds(activity.applicationContext, allowColdStartAppOpen)
                    } else {
                        _appOpenLoadState.value = AppOpenLoadState.FAILED
                    }
                    onReady()
                }
            },
            { err ->
                updatePrivacyFlag(consentInfo)
                Log.w(TAG, "UMP note: ${err.message}")
                if (consentInfo.canRequestAds() || isUsingTestIds()) {
                    initializeMobileAds(activity.applicationContext, allowColdStartAppOpen)
                } else {
                    _appOpenLoadState.value = AppOpenLoadState.FAILED
                }
                onReady()
            }
        )
    }

    private fun updatePrivacyFlag(info: ConsentInformation) {
        _privacyOptionsRequired.value =
            info.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
    }

    fun showPrivacyOptionsForm(activity: Activity, onDismiss: () -> Unit = {}) {
        UserMessagingPlatform.showPrivacyOptionsForm(activity) {
            updatePrivacyFlag(UserMessagingPlatform.getConsentInformation(activity))
            onDismiss()
        }
    }

    private fun initializeMobileAds(context: Context, allowColdStartAppOpen: Boolean) {
        if (!initialized) {
            initialized = true
            runCatching {
                val cfg = RequestConfiguration.Builder()
                    .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_T)
                    .build()
                MobileAds.setRequestConfiguration(cfg)
                MobileAds.initialize(context) {
                    _adsReady.value = true
                    if (allowColdStartAppOpen && isEligibleForColdStartAppOpen(context)) {
                        preloadAppOpen(context)
                    }
                }
            }.onFailure {
                Log.e(TAG, "MobileAds init failed", it)
                _appOpenLoadState.value = AppOpenLoadState.FAILED
            }
        } else {
            _adsReady.value = true
            if (allowColdStartAppOpen && isEligibleForColdStartAppOpen(context)) {
                preloadAppOpen(context)
            }
        }
    }

    private fun preloadAppOpen(context: Context) {
        if (!ADS_ENABLED || !APP_OPEN_ENABLED || isLoadingAppOpen) return
        val existing = appOpenAd
        if (existing != null && (System.currentTimeMillis() - appOpenLoadedAtMs) < APP_OPEN_EXPIRY_MS) {
            _appOpenLoadState.value = AppOpenLoadState.READY
            return
        }
        isLoadingAppOpen = true
        _appOpenLoadState.value = AppOpenLoadState.LOADING
        AppOpenAd.load(
            context,
            APP_OPEN_UNIT_ID,
            AdRequest.Builder().build(),
            object : AppOpenAd.AppOpenAdLoadCallback() {
                override fun onAdLoaded(ad: AppOpenAd) {
                    appOpenAd = ad
                    appOpenLoadedAtMs = System.currentTimeMillis()
                    isLoadingAppOpen = false
                    _appOpenLoadState.value = AppOpenLoadState.READY
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    Log.w(TAG, "AppOpen failed: ${error.message}")
                    appOpenAd = null
                    isLoadingAppOpen = false
                    _appOpenLoadState.value = AppOpenLoadState.FAILED
                }
            }
        )
    }

    fun showAppOpenIfReady(activity: Activity, onFinished: () -> Unit) {
        val ad = appOpenAd
        if (
            !ADS_ENABLED ||
            !APP_OPEN_ENABLED ||
            isShowingFullScreenAd ||
            ad == null ||
            (System.currentTimeMillis() - appOpenLoadedAtMs) >= APP_OPEN_EXPIRY_MS ||
            !isEligibleForColdStartAppOpen(activity)
        ) {
            onFinished()
            return
        }
        isShowingFullScreenAd = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                isShowingFullScreenAd = false
                appOpenAd = null
                _appOpenLoadState.value = AppOpenLoadState.IDLE
                onFinished()
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                isShowingFullScreenAd = false
                appOpenAd = null
                _appOpenLoadState.value = AppOpenLoadState.IDLE
                onFinished()
            }

            override fun onAdShowedFullScreenContent() {
                val now = System.currentTimeMillis()
                activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                    .putLong(KEY_LAST_APP_OPEN_MS, now)
                    .putLong(KEY_LAST_ANY_FULLSCREEN_MS, now)
                    .apply()
            }
        }
        ad.show(activity)
    }

    private fun isEligibleForInterstitial(context: Context): Boolean {
        if (!ADS_ENABLED || !INTERSTITIAL_ENABLED || !_adsReady.value) return false
        if (getLaunchCount(context) < 2) return false
        if (getAdFreeMinutesRemaining(context) > 0) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val lastInter = prefs.getLong(KEY_LAST_INTERSTITIAL_MS, 0L)
        val lastAny = prefs.getLong(KEY_LAST_ANY_FULLSCREEN_MS, 0L)
        return (now - lastInter) >= INTERSTITIAL_COOLDOWN_MS && (now - lastAny) >= GLOBAL_FULLSCREEN_GAP_MS
    }

    fun preloadInterstitialIfEligible(context: Context) {
        if (!isEligibleForInterstitial(context) || interstitialAd != null || isLoadingInterstitial) return
        isLoadingInterstitial = true
        InterstitialAd.load(
            context.applicationContext,
            INTERSTITIAL_UNIT_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialAd = ad
                    isLoadingInterstitial = false
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    Log.w(TAG, "Interstitial failed: ${error.message}")
                    interstitialAd = null
                    isLoadingInterstitial = false
                }
            }
        )
    }

    fun maybeShowInterstitial(activity: Activity, reason: String) {
        val ad = interstitialAd ?: return
        if (isShowingFullScreenAd || !isEligibleForInterstitial(activity)) return
        isShowingFullScreenAd = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                isShowingFullScreenAd = false
                interstitialAd = null
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                isShowingFullScreenAd = false
                interstitialAd = null
            }

            override fun onAdShowedFullScreenContent() {
                Log.d(TAG, "Interstitial shown ($reason)")
                val now = System.currentTimeMillis()
                activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                    .putLong(KEY_LAST_INTERSTITIAL_MS, now)
                    .putLong(KEY_LAST_ANY_FULLSCREEN_MS, now)
                    .apply()
            }
        }
        ad.show(activity)
    }

    fun showRewardedAdFree(activity: Activity, onResult: (granted: Boolean, minutesRemaining: Int) -> Unit) {
        if (!ADS_ENABLED || !REWARDED_ENABLED || !_adsReady.value || isShowingFullScreenAd) {
            onResult(false, getAdFreeMinutesRemaining(activity))
            return
        }
        val ready = rewardedAd
        if (ready != null) {
            presentRewarded(activity, ready, onResult)
            return
        }
        if (isLoadingRewarded) {
            onResult(false, getAdFreeMinutesRemaining(activity))
            return
        }
        isLoadingRewarded = true
        RewardedAd.load(
            activity.applicationContext,
            REWARDED_UNIT_ID,
            AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    isLoadingRewarded = false
                    rewardedAd = ad
                    presentRewarded(activity, ad, onResult)
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    isLoadingRewarded = false
                    rewardedAd = null
                    Log.w(TAG, "Rewarded failed: ${error.message}")
                    onResult(false, getAdFreeMinutesRemaining(activity))
                }
            }
        )
    }

    private fun presentRewarded(
        activity: Activity,
        ad: RewardedAd,
        onResult: (granted: Boolean, minutesRemaining: Int) -> Unit
    ) {
        var earned = false
        isShowingFullScreenAd = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                isShowingFullScreenAd = false
                rewardedAd = null
                onResult(earned, getAdFreeMinutesRemaining(activity))
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                isShowingFullScreenAd = false
                rewardedAd = null
                onResult(false, getAdFreeMinutesRemaining(activity))
            }
        }
        ad.show(activity) {
            earned = true
            val until = System.currentTimeMillis() + REWARDED_AD_FREE_MS
            activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                .putLong(KEY_AD_FREE_UNTIL_MS, until)
                .apply()
            _adFreeUntilMs.value = until
        }
    }
}

@Composable
fun OjoF3nixAdBanner(modifier: Modifier = Modifier) {
    val adsReady by AdManager.adsReady.collectAsStateWithLifecycle()
    val bannersAllowed by AdManager.bannersAllowed.collectAsStateWithLifecycle()
    val adFreeUntil by AdManager.adFreeUntilMs.collectAsStateWithLifecycle()
    val isBannerAdFree = adFreeUntil > System.currentTimeMillis()

    if (!AdManager.ADS_ENABLED || !AdManager.BANNER_ENABLED || !adsReady || !bannersAllowed || isBannerAdFree) {
        return
    }

    val context = LocalContext.current
    val screenWidthDp = LocalConfiguration.current.screenWidthDp.coerceAtLeast(320)
    val adView = remember(screenWidthDp) {
        AdView(context).apply {
            adUnitId = AdManager.BANNER_UNIT_ID
            setAdSize(
                AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(context, screenWidthDp)
            )
            loadAd(AdRequest.Builder().build())
        }
    }

    DisposableEffect(adView) {
        onDispose {
            runCatching { adView.destroy() }
        }
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(Color(0xFF04070F)),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        HorizontalDivider(thickness = 0.5.dp, color = Color(0xFF1E293B))
        Box(
            modifier = Modifier.fillMaxWidth(),
            contentAlignment = Alignment.Center
        ) {
            AndroidView(factory = { adView })
        }
    }
}
