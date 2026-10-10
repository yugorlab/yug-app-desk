# Yugor Desk v0.5.1 — Android APK via GitHub Actions

Same Yugor Desk v0.5, with two Android-specific fixes:

1. **Android 15 navigation and status bars:** `android.adjustMarginsForEdgeToEdge: auto` lets Capacitor inset the WebView so the top header and the bottom five navigation buttons are not covered by system UI. CSS viewport safe-area fallbacks remain available.
2. **Proper Android launcher icon:** generated from `web/icon.svg` and copied by `scripts/setup-android.mjs` into Android resources, including adaptive and legacy launcher icon variants. The web icon alone is not enough for Android.

## How to update

Upload the *contents* of this project ZIP into the same GitHub repository, keeping its `.github/workflows` folder, and replace previous files. Run **Actions → Build Yugor Desk Android APK → Run workflow**, then download the artifact **Yugor-Desk-v0.5.1-debug-APK** and install `app-debug.apk`.

**Installation/signing warning:** Every new GitHub Actions debug build may use a different debug signing key. If Android refuses to install this version over the old APK, export your existing JSON backup from Yugor Desk first, then uninstall the old APK, install the new one, and import the backup. Uninstalling without a backup deletes local data. For in-place updates across builds, configure persistent release signing later.

This project bundles the app with `npm run android:init`: it builds the web assets, generates the native Android project and icons, and syncs Capacitor. Do not upload an `android/` folder from an older build over a new one.

The updated APK was **not compiled or tested on the actual HONOR device** here. The native notification delivery and edge-to-edge behavior still require verification after your GitHub Actions build.
