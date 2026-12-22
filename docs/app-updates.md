# In-app updates

Users who installed the APK get new versions inside the app. No Play Store is
needed.

## How it works for users

1. About 4 s after launch (at most once every 6 hours), the app reads
   `app/update.json` from the `K45movies-api` repo on GitHub.
2. If its `versionCode` is higher than the installed app's, an **Update
   available** sheet shows the version and what changed. It offers **Update
   now**, **Later** and **Skip this version**.
3. **Update now** downloads the APK inside the app with a progress bar. Then
   Android's installer opens.
   - The first time, Android asks to allow K45movies to install apps. That's
     one switch, then back.
4. Android replaces the app. Watch history, downloads, providers and settings
   are kept.

Users can also check by hand: **Preferences → App → Check for updates**. That
row also shows the installed version.

## Releasing an update

1. **Build the APK the same way and with the same signing key as the APK your
   users have.** Android refuses to install an update signed with a different
   key; users would have to uninstall and lose their data. If you build with
   EAS, keep using the same EAS project and credentials.
   - EAS sets `versionCode` itself (`appVersionSource: "remote"`,
     `autoIncrement`), so every build is higher than the last.
   - Raise `version` in `app.json` (for example 1.0.0 → 1.1.0); that is the
     name users see.
2. **Upload the APK** somewhere with a direct https download link. A GitHub
   Release on `K45movies-api` works:
   `https://github.com/Khiladi45/K45movies-api/releases/download/v1.1.0/K45movies-1.1.0.apk`
3. **Write `update.json`** from the APK:
   ```powershell
   node scripts/publish-update.js .\K45movies-1.1.0.apk https://github.com/Khiladi45/K45movies-api/releases/download/v1.1.0/K45movies-1.1.0.apk --notes "Faster NetMirror|Downloads keep their audio"
   ```
   The script reads the version from the APK and records its exact size. The
   app rejects a download of any other size. The file is written to
   `../K45movies-api/app/update.json`.
4. **Commit and push `K45movies-api`.** Apps see the update on their next
   check.

To force everyone off a broken version, add `--min <versionCode>`. Users below
that versionCode get **Update required**, which can't be dismissed.

## The update.json fields

| Field | Meaning |
|---|---|
| `versionCode` | Must be higher than the installed app's to offer the update |
| `versionName` | Shown to users |
| `apkUrl` | https link to the APK |
| `sizeBytes` | Exact APK size; a download of another size is rejected |
| `notes` | List of changes, one line each |
| `minSupportedVersionCode` | Optional; below this the update is required |

## Provider changes need no app update

Providers download from `K45movies-api` on their own. Pushing provider fixes
reaches users without a new APK. Ship an APK only for app changes (screens,
player, downloads, native code).

## Testing a development build

Run Metro with `EXPO_PUBLIC_K45_UPDATE_URL` pointing at a local `update.json`.
Development builds also accept an `http://` APK link. Release builds ignore both
and always use GitHub over https.
