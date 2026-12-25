import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        keystorePropertiesFile.inputStream().use { load(it) }
    }
}

// Optional local file `android/admob.properties` (excluded from git) for real Play Store AdMob IDs
val admobPropertiesFile = rootProject.file("admob.properties")
val admobProperties = Properties().apply {
    if (admobPropertiesFile.exists()) {
        admobPropertiesFile.inputStream().use { load(it) }
    }
}

// Official Google AdMob TEST IDs (always used in debug APK installed on personal phone — 0% risk!)
val googleTestAppId = "ca-app-pub-3940256099942544~3347511713"
val googleTestBannerId = "ca-app-pub-3940256099942544/9214589741"
val googleTestAppOpenId = "ca-app-pub-3940256099942544/9257395921"
val googleTestInterstitialId = "ca-app-pub-3940256099942544/1033173712"
val googleTestRewardedId = "ca-app-pub-3940256099942544/5224354917"

val prodAppId = admobProperties.getProperty("ADMOB_APP_ID")?.takeIf { it.isNotBlank() } ?: googleTestAppId
val prodBannerId = admobProperties.getProperty("ADMOB_BANNER_ID")?.takeIf { it.isNotBlank() } ?: googleTestBannerId
val prodAppOpenId = admobProperties.getProperty("ADMOB_APP_OPEN_ID")?.takeIf { it.isNotBlank() } ?: googleTestAppOpenId
val prodInterstitialId = admobProperties.getProperty("ADMOB_INTERSTITIAL_ID")?.takeIf { it.isNotBlank() } ?: googleTestInterstitialId
val prodRewardedId = admobProperties.getProperty("ADMOB_REWARDED_ID")?.takeIf { it.isNotBlank() } ?: googleTestRewardedId

android {
    namespace = "com.f3nix.ojo"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.f3nix.ojo"
        minSdk = 26
        targetSdk = 36
        versionCode = 7
        versionName = "1.7.1"

        vectorDrawables {
            useSupportLibrary = true
        }
    }

    signingConfigs {
        create("release") {
            val storeFilePath = keystoreProperties.getProperty("storeFile")
            if (!storeFilePath.isNullOrBlank()) {
                storeFile = rootProject.file(storeFilePath)
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Production Google Play AAB: injects REAL FenixGames AdMob IDs from android/admob.properties
            manifestPlaceholders["admobAppId"] = prodAppId
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"$prodBannerId\"")
            buildConfigField("String", "ADMOB_APP_OPEN_UNIT_ID", "\"$prodAppOpenId\"")
            buildConfigField("String", "ADMOB_INTERSTITIAL_UNIT_ID", "\"$prodInterstitialId\"")
            buildConfigField("String", "ADMOB_REWARDED_UNIT_ID", "\"$prodRewardedId\"")

            isMinifyEnabled = true
            isShrinkResources = true
            if (keystorePropertiesFile.exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            // Personal phone debug APK: ALWAYS 100% Google Official TEST IDs (zero risk to your AdMob account!)
            manifestPlaceholders["admobAppId"] = googleTestAppId
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"$googleTestBannerId\"")
            buildConfigField("String", "ADMOB_APP_OPEN_UNIT_ID", "\"$googleTestAppOpenId\"")
            buildConfigField("String", "ADMOB_INTERSTITIAL_UNIT_ID", "\"$googleTestInterstitialId\"")
            buildConfigField("String", "ADMOB_REWARDED_UNIT_ID", "\"$googleTestRewardedId\"")

            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
        jniLibs {
            useLegacyPackaging = false
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.webkit)

    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.play.services.ads)
    implementation(libs.user.messaging.platform)
    implementation(libs.play.review.ktx)
}
