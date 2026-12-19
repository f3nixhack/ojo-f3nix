# Keep JS Bridge methods called from Ojo F3nix WebView
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.f3nix.ojo.MainActivity$OjoF3nixJsBridge { *; }

# Keep Google Mobile Ads & UMP Consent SDK
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
-keep class com.google.android.play.core.review.** { *; }
