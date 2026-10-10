# Yugor Desk v0.5 — Android source project

This package contains the full web app and a Capacitor wrapper with **on-device scheduled reminders**. The APK is **not prebuilt**. You need Node.js, internet for dependency installation, Android Studio + Android SDK to build/install and test on an Android phone.

## Build

1. `npm install`
2. `npm run android:init` (initial generation, once; this creates `android/`)
3. `npm run android:open` and run/build in Android Studio
4. For later HTML/JS changes: `npm run android:sync`

If `android/` is already generated, don't run android:init again. Make sure the generated AndroidManifest has `POST_NOTIFICATIONS` and `SCHEDULE_EXACT_ALARM` permissions (automatically inserted during `android:init`).

## Use

- Planner → add/edit task → set Due date, Task time and Remind me.
- Profile & settings → Smart reminders → Enable reminders (grants notification permission).
- Android's **Alarms & reminders** special app access may be needed for exact timing. Without it, Android may delay notifications.
- Test using **Send test reminder**; wait ~10 seconds, with app in the background.
- The user can close the app; reminders are scheduled natively, no internet or server needed. But force-stopping the app, revoking permissions, aggressive battery optimizations, or restarting the device can interfere. Test after reboot on the target HONOR/Android device.
- Reopening the app resynchronizes future reminders.

This edition uses its own Android WebView storage. To migrate existing browser data, export a JSON backup from the web app and restore it within the Android app. No automatic syncing.

**No APK has been compiled/tested in this environment.** The web functionality can be checked in the browser, but native reminders require an installed build.
