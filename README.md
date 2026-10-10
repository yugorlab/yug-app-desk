# Yugor Desk Android v0.5.2

A GitHub Actions-ready Android Capacitor project, updated from v0.5.1. Features a custom white **Y + star** notification icon and two Android channels: **Task reminders** and **System notifications**. Keeps the existing launcher icon, Edge-to-Edge fix, offline records and the stable task channel ID. The npm dependency `@capacitor/local-notifications` is pinned to **7.0.7**.

## Build

1. Upload the *contents* of this folder to your GitHub repository, including hidden `.github`.
2. Open **Actions → Build Yugor Desk Android APK → Run workflow**.
3. Download **Yugor-Desk-v0.5.2-debug-APK** from **Artifacts** once the build succeeds.
4. Extract `app-debug.apk` and install on Android. Take a JSON backup from the existing app before uninstalling: GitHub debug builds may use incompatible signing keys.

See `TECH_SPEC_RU.md` for implementation and verification details.
