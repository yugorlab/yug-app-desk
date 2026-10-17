# Yugor Desk v0.5.4 — Project Folders

The signed Android build now supports opening a project to browse everything
assigned to it. No changes to the existing local database schema.

## What's new

- Open any project by tapping its main card; use **All projects** to return.
- View planned tasks, completed work entries, and notes grouped by type.
- Filter **All / Planned / Work log / Notes**, with live counts.
- Create a planned task, work entry, or note directly inside the project.
  The correct project is preselected in each editor.
- Edit existing items and mark planned tasks complete from the project view.
- **Build report** goes to the report builder with the project preselected.
- Works in the existing responsive Midnight Teal UI, including mobile.

## Install as an update

Upload all files from this archive into the **same GitHub repository** as the
previous signed release. Keep the `.github` folder and existing GitHub Secrets.
In **Actions**, run **Build Yugor Desk SIGNED update APK**. Download the
`Yugor-Desk-v0.5.4-SIGNED-update-APK` artifact and install its
`app-release.apk` over your signed v0.5.3 installation.

**Do not use the debug workflow** for updating a signed installation. Do not
replace or regenerate the existing signing key. Use the original keystore
stored privately, and retain the same app ID (`app.yugor.desk`).

The workflow's `versionCode` is derived from its GitHub run number. This is
monotonic when run from the same workflow in the same repository. Migrating to
another repository may require a higher code.

Before updating, export a JSON backup: Profile → Download .json backup.
This is an install-over update, not silent automatic installation. Android
will still ask you to approve an APK downloaded outside Google Play.

Saved reports remain independent snapshots; they're not tagged with a project
in the existing data model. **Build report** generates from work journal entries
assigned to that project, while project notes are listed inside the folder.

For complete signing setup and precautions, see `SIGNED_UPDATES_RU.md`.
