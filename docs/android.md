# Android APK

The Android app is a native Capacitor shell around the same web application used by the browser and PWA. It does not contain a separate implementation of PDF operations.

## Build

Requirements: Node.js 24+, Android Studio, Android SDK 36, and JDK 21. Capacitor 9 requires Android 8.0 (API 26) or newer.

```bash
npm install
npm run fetch:wasm
npm run build
npm run android:prepare
npx cap sync android
cd android
./gradlew assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. After changing web code, run `npm run android:sync` before rebuilding.

## Offline and isolation

- The APK embeds the UI, JavaScript workers, ZetaJS bridge, and pinned LibreOffice WebAssembly files.
- The app uses the trusted local `https://localhost` origin.
- AndroidX WebKit 1.18.0's cross-origin-isolated allowlist is restricted to that exact origin. The document also receives the required Document-Isolation-Policy header.
- COOP, COEP and CORP headers are applied to local app responses only.
- The generated Android manifest has no INTERNET permission; the installed app cannot make normal network requests.
- Android System WebView must support `CROSS_ORIGIN_ISOLATED_ALLOWLIST`. Unsupported devices must show that DOCX conversion is unavailable; the app must not silently weaken isolation.

## Acceptance checks still required

A successful build only proves that the APK packages correctly. A physical-device test must verify SharedArrayBuffer, LibreOffice startup, DOCX → PDF, PDF → DOCX, file picker, result saving/sharing, and every PDF operation in airplane mode. This must be tested on supported Android System WebView versions before calling the APK release-ready.
