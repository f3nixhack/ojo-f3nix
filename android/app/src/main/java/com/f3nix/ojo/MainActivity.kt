package com.f3nix.ojo

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import com.f3nix.ojo.ads.AdManager
import com.f3nix.ojo.ads.OjoF3nixAdBanner
import com.google.android.play.core.review.ReviewManagerFactory
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {

    private var webViewRef: WebView? = null
    private var lastBackPressMs: Long = 0L
    private var showSplash by mutableStateOf(true)
    private var webAppReady by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(AndroidColor.parseColor("#04070F")),
            navigationBarStyle = SystemBarStyle.dark(AndroidColor.parseColor("#04070F"))
        )

        AdManager.onAppLaunch(this)
        AdManager.setBannersAllowed(false)

        val eligibleForSplashAd = AdManager.isEligibleForColdStartAppOpen(this)
        AdManager.requestConsentAndInitialize(
            activity = this,
            allowColdStartAppOpen = eligibleForSplashAd
        )

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val now = System.currentTimeMillis()
                if (now - lastBackPressMs < 2000L) {
                    finish()
                } else {
                    lastBackPressMs = now
                    Toast.makeText(
                        this@MainActivity,
                        "Tocá de nuevo para salir de Ojo F3nix",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        })

        setContent {
            OjoF3nixScreen(
                showSplash = showSplash,
                webAppReady = webAppReady,
                eligibleForSplashAd = eligibleForSplashAd,
                onCreateWebView = { createConfiguredWebView() },
                onFinishSplash = {
                    showSplash = false
                    AdManager.setBannersAllowed(true)
                }
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(): WebView {
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val wv = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(AndroidColor.parseColor("#04070F"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                allowFileAccess = false
                allowContentAccess = true
                useWideViewPort = true
                loadWithOverviewMode = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            addJavascriptInterface(OjoF3nixJsBridge(), "OjoF3nixAndroid")

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    if (consoleMessage != null) {
                        Log.d(
                            "OjoF3nixWeb",
                            "[${consoleMessage.messageLevel()}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                        )
                    }
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val uri = request.url
                    if (uri.host == "appassets.androidplatform.net") {
                        val rawPath = uri.path ?: "/"
                        val mappedPath = if (rawPath == "/" || rawPath.isEmpty()) {
                            "/www/index.html"
                        } else if (rawPath.startsWith("/www/")) {
                            rawPath
                        } else {
                            "/www$rawPath"
                        }
                        val mappedUri = uri.buildUpon().path(mappedPath).build()
                        val resp = assetLoader.shouldInterceptRequest(mappedUri)
                        if (resp == null) {
                            Log.w("OjoF3nixWeb", "Asset 404: $mappedPath")
                        }
                        return resp
                    }
                    return null
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    Log.e("OjoF3nixWeb", "Error ${error.errorCode}: ${error.description} on ${request.url}")
                }

                override fun onReceivedHttpError(
                    view: WebView,
                    request: WebResourceRequest,
                    errorResponse: WebResourceResponse
                ) {
                    Log.w("OjoF3nixWeb", "HTTP ${errorResponse.statusCode} on ${request.url}")
                }

                override fun onRenderProcessGone(
                    view: WebView,
                    detail: RenderProcessGoneDetail
                ): Boolean {
                    Log.e("OjoF3nixWeb", "RenderProcessGone didCrash=${detail.didCrash()}")
                    return false
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val url = request.url.toString()
                    if (request.url.host == "appassets.androidplatform.net") {
                        return false
                    }
                    openInExternalBrowser(url)
                    return true
                }
            }

            loadUrl("https://appassets.androidplatform.net/index.html")
        }
        webViewRef = wv
        return wv
    }

    private fun openInExternalBrowser(url: String) {
        runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
    }

    override fun onResume() {
        super.onResume()
        webViewRef?.onResume()
    }

    override fun onPause() {
        webViewRef?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webViewRef?.let { wv ->
            runCatching {
                wv.removeJavascriptInterface("OjoF3nixAndroid")
                wv.stopLoading()
                wv.destroy()
            }
        }
        webViewRef = null
        super.onDestroy()
    }

    inner class OjoF3nixJsBridge {

        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun isDebugBuild(): Boolean = BuildConfig.DEBUG

        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun onWebAppReady() {
            runOnUiThread {
                webAppReady = true
            }
        }

        @JavascriptInterface
        fun preloadInterstitial() {
            runOnUiThread {
                AdManager.preloadInterstitialIfEligible(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun maybeShowInterstitial(reason: String) {
            runOnUiThread {
                AdManager.maybeShowInterstitial(this@MainActivity, reason)
            }
        }

        @JavascriptInterface
        fun showRewardedAdFree() {
            runOnUiThread {
                AdManager.showRewardedAdFree(this@MainActivity) { granted, mins ->
                    val js = "window.__OJO_F3NIX_REWARD_CB__ && window.__OJO_F3NIX_REWARD_CB__(${if (granted) "true" else "false"}, $mins);"
                    webViewRef?.evaluateJavascript(js, null)
                    if (granted) {
                        Toast.makeText(
                            this@MainActivity,
                            "¡Listo! Banner oculto por $mins minutos.",
                            Toast.LENGTH_SHORT
                        ).show()
                    } else {
                        Toast.makeText(
                            this@MainActivity,
                            "No se pudo cargar el anuncio ahora. Probá en unos segundos.",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                }
            }
        }

        @JavascriptInterface
        fun getAdFreeMinutesRemaining(): Int =
            AdManager.getAdFreeMinutesRemaining(this@MainActivity)

        @JavascriptInterface
        fun isPrivacyOptionsRequired(): Boolean =
            AdManager.privacyOptionsRequired.value

        @JavascriptInterface
        fun showPrivacyOptions() {
            runOnUiThread {
                AdManager.showPrivacyOptionsForm(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun requestInAppReview() {
            runOnUiThread {
                runCatching {
                    val manager = ReviewManagerFactory.create(this@MainActivity)
                    manager.requestReviewFlow().addOnCompleteListener { task ->
                        if (task.isSuccessful) {
                            manager.launchReviewFlow(this@MainActivity, task.result)
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            runOnUiThread {
                openInExternalBrowser(url)
            }
        }

        @JavascriptInterface
        fun shareText(title: String, text: String) {
            runOnUiThread {
                runCatching {
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, text)
                    }
                    startActivity(Intent.createChooser(send, title))
                }
            }
        }
    }

    @Composable
    private fun OjoF3nixScreen(
        showSplash: Boolean,
        webAppReady: Boolean,
        eligibleForSplashAd: Boolean,
        onCreateWebView: () -> WebView,
        onFinishSplash: () -> Unit
    ) {
        LaunchedEffect(showSplash, webAppReady) {
            if (!showSplash) return@LaunchedEffect
            val started = System.currentTimeMillis()
            val maxWait = if (eligibleForSplashAd) AdManager.SPLASH_AD_MAX_WAIT_MS else 1_200L
            while (System.currentTimeMillis() - started < maxWait) {
                val adState = AdManager.appOpenLoadState.value
                if (eligibleForSplashAd && adState == AdManager.AppOpenLoadState.READY) {
                    AdManager.showAppOpenIfReady(this@MainActivity) {
                        onFinishSplash()
                    }
                    return@LaunchedEffect
                }
                if (webAppReady && (!eligibleForSplashAd || adState == AdManager.AppOpenLoadState.FAILED)) {
                    delay(250L)
                    onFinishSplash()
                    return@LaunchedEffect
                }
                delay(120L)
            }
            if (eligibleForSplashAd && AdManager.appOpenLoadState.value == AdManager.AppOpenLoadState.READY) {
                AdManager.showAppOpenIfReady(this@MainActivity) {
                    onFinishSplash()
                }
            } else {
                onFinishSplash()
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF04070F))
                .windowInsetsPadding(WindowInsets.systemBars)
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Full 3D WebGL Globe & UI
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                ) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { onCreateWebView() }
                    )
                }

                // Native AdMob Anchored Adaptive Banner strictly BELOW WebView (zero overlap!)
                OjoF3nixAdBanner()
            }

            // Branded Launch Splash (coordinates App Open Ad cleanly)
            AnimatedVisibility(
                visible = showSplash,
                exit = fadeOut()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF04070F)),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ojo_f3nix_brand_icon),
                        contentDescription = "Ojo F3nix",
                        modifier = Modifier
                            .size(116.dp)
                            .clip(RoundedCornerShape(28.dp))
                    )
                    Spacer(modifier = Modifier.height(18.dp))
                    Text(
                        text = "OJO F3NIX",
                        color = Color(0xFF38BDF8),
                        fontSize = 24.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 3.sp
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Mapa Mundial 3D · Clima · Cámaras · Seguridad",
                        color = Color(0xFF94A3B8),
                        fontSize = 12.sp
                    )
                    Spacer(modifier = Modifier.height(22.dp))
                    LinearProgressIndicator(
                        modifier = Modifier
                            .width(160.dp)
                            .height(3.dp)
                            .clip(RoundedCornerShape(99.dp)),
                        color = Color(0xFF22D3EE),
                        trackColor = Color(0xFF0F172A)
                    )
                }
            }
        }
    }
}
