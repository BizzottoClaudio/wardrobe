# Local backup: export and import

Wardrobe keeps everything on your computer. An export is a single `.zip` file that you can keep anywhere and import on the same computer or on another Wardrobe installation (web or desktop app). There are three:

| Export | What it holds | What importing it does |
| --- | --- | --- |
| **Everything** (`all`) | The whole wardrobe: items with the tags you edited, outfits, inspo, wishlist, cheat sheets, suitcases, preferences, color profile, browser state, AI mode, every image and both reference photos. Optionally your settings and, encrypted with a passphrase, your API keys | Replaces the whole archive ([Import](#4-import)). It is the only one that restores a wardrobe |
| **Original photos** (`originals`) | The photos you uploaded (`originals/`), the ones an item created from a photo keeps inside `library.json`, and the reference photos | Adds and replaces photos ([Import of a photo-only file](#import-of-a-photo-only-file)) |
| **Generated photos** (`generated`) | Every other image: cutouts, modeled photos, outfits, cheat sheets, inspo and wishlist images | Adds and replaces photos |

Wardrobe keeps the original photos of the garments imported since 8 October 2026. For older garments it never stored them, so no export can include them.

Design and contracts: [local-backup-implementation.md](local-backup-implementation.md) and, for the photo-only files, [remove-cloud-export-import-plan.md](remove-cloud-export-import-plan.md).

## 1. What a file contains

| Part | Always | Notes |
| --- | --- | --- |
| `data/…` | yes | The portable archive: the same allowlist as `import-data` (catalogs, `imported/`, `outfit-images/`, `inspo-assets/`, `originals/`, `model-reference*`). A photo-only file has only its photos, no catalog. |
| `settings/config.json` | optional | Non-secret AI settings: `AI_PROVIDER`, the models, qualities and options of each provider. Never in a photo-only file. |
| `settings/secrets.json` | optional | API keys (`OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY_TEST`, `GEMINI_API_KEY_PROD`, `MINIMAX_API_KEY`), **always** encrypted (scrypt + AES-256-GCM). There is no unencrypted export of secrets. Never in a photo-only file. |
| `backup.json` | yes | The manifest, last in the zip: backup id, date, app version, size and SHA-256 of every file. A photo-only file has manifest version 2, which adds `content`; versions of Wardrobe older than that refuse it as made by a newer version. |

Never in a file: `.env`, `.local-backup/`, `jobs/` (imports still in review), locks, caches, temporary files, and machine-bound settings (`WARDROBE_*`, paths, port, allowed hosts, any `*_API_BASE_URL`).

The zip uses no compression (images are already compressed), so its size is about the size of what it holds. In a whole-wardrobe file `data/` is exactly a data folder that `import-data` accepts: unzipping by hand gives you a portable folder without any Wardrobe tool. Photos keep the names they have in the archive (`originals/<sha256>.jpg`, `imported/<id>-garment.png`), so that an import can put them back.

An invalid archive (a catalog that cites a missing image, a broken catalog) is never exported whole: the export fails with the list of problems. A photo-only export needs readable catalogs but accepts missing images, so you can save what is there; with no photo of the chosen kind it fails with `export_empty`. File names that cannot be created on every system (`:` or `?` in a name, `CON`, a trailing dot, two names that differ only in case, non-ASCII pairs included, such as `straße.png` and `STRASSE.png`, which macOS treats as one name…) fail the export too (`backup_unportable_path`): rename them first.

## 2. Export

### Web app (`npm run dev`, `npm run start`)

Open **Settings** (gear) › **Export and import**, pick one of the three tiles, **Everything**, **Original photos** or **Generated photos**, then **Export**. With **Everything** you can tick **Include AI settings** to add the non-secret settings. What is left out and the command-line equivalents sit under two closed notes below the button. Wardrobe checks the archive first (an error shows the problems instead of downloading a broken file), then the browser downloads `wardrobe-backup-<YYYYMMDD-HHmmss>.zip` (`wardrobe-originals-…` and `wardrobe-generated-…` for photos only) with its own progress.

- **API keys and tokens are never downloaded through the browser**, not even encrypted: the page may be open on another device (a phone through Tailscale) and anyone who can reach the server could pick the passphrase. To include them, use the command line (below) or the desktop app.
- The export takes a consistent snapshot in a moment (hard links in `<data>/.local-backup/export/`, no copy of the bytes) and then streams the zip, so you can keep using Wardrobe while a long download runs. On a volume without hard links (FAT/exFAT) the files are read live and the export fails with "the archive changed" if one is modified meanwhile: just retry.
- One export at a time. While an import holds the archive in maintenance the button waits.

HTTP API (same origin only): `GET /api/local-backup/status`, `POST /api/local-backup/export/check` with `{ "content": "all"|"originals"|"generated", "settings": true|false }`, `GET /api/local-backup/export/download?content=…&settings=0|1` (`content` defaults to `all`; settings go only with `all`). A request that asks for secrets is refused with `400 invalid_request`; a download that the browser marks as coming from another site (`Sec-Fetch-Site: cross-site` or `same-site`) is refused with `403`.

### Command line

Safe to run while the server is running:

```bash
npm run export-data -- --to ~/Backups/wardrobe.zip                      # the whole wardrobe
npm run export-data -- --to ~/Backups/wardrobe.zip --settings           # + non-secret settings
npm run export-data -- --to ~/Backups/wardrobe.zip --secrets            # + API keys, encrypted
npm run export-data -- --to ~/Backups/originals.zip --content originals # only the original photos
npm run export-data -- --to ~/Backups/generated.zip --content generated # only the generated and edited ones
node scripts/server.mjs export-data --to <file.zip> [--content all|originals|generated] [--data-dir <dir>] [--root <dir>] [--settings] [--secrets] [--passphrase-stdin] [--force] [--progress]
```

- Settings are read from the process environment, then from `<root>/.env` (`--root` defaults to the current directory). `npm run export-data` loads `.env` itself.
- `--settings` and `--secrets` go only with the whole wardrobe. `--secrets` implies `--settings` and asks for a passphrase (twice) when stdin is a terminal; `--passphrase-stdin` reads it from the first line of stdin instead. The passphrase never goes on the command line.
- The destination's folder must exist and must not be inside the data folder; an existing file needs `--force`.
- Prints one JSON line on stdout: `{ "ok": true, "to", "backupId", "content", "files", "bytes", "zipBytes", "settings", "warnings" }`.

### Desktop app

Tray / menu bar icon › **Settings…** › **Storage** › **Export**: choose everything, only the original photos or only the generated ones, then **Export…** and pick where to save (the window opens on the Desktop). With everything, the AI settings and the stored API keys are ticked from the start: choose a passphrase for the keys, or untick them. The app passes its settings and keychain values to the same `export-data` command; nothing is written to a `.env`. In the app's own window the web **Export and import** tab points here.

## 3. The passphrase

- 12 to 1024 characters (counted after Unicode normalization).
- **There is no recovery.** If you lose it, the archive and the non-secret settings still import; the keys must be entered again.
- It is checked only when you import the secrets. A wrong passphrase changes nothing.

## 4. Import

Importing a whole-wardrobe file **replaces the whole archive** of the target installation with the file's content; it never merges. (A photo-only file works differently: see [below](#import-of-a-photo-only-file).) Every such import keeps what it replaced next to the data folder as `<data>.before-import-<timestamp>` (with `-1`, `-2`… when that name is taken); delete it yourself once you are happy. From the command line and the desktop app it is the whole previous data folder. The web import keeps the previous archive files only (`.env` and `jobs/` stay where they are); when the folder cannot be moved next to the data folder (another volume, no permission on the parent folder) it stays inside it as `<data>/.local-backup/<data>.before-import-<timestamp>`, and when that fails too the import still completes and its outcome says that no copy was kept. Over an empty archive the web import keeps nothing. An imported archive always gets a higher archive generation than the one it replaces, so tabs that were open reload it.

### Command line (web installation)

Stop the server that uses the data folder (`npm run start` / `npm run dev`) first, then:

```bash
node scripts/server.mjs backup-inspect --from ~/Backups/wardrobe.zip       # what is inside, without importing
node scripts/server.mjs import-data --from ~/Backups/wardrobe.zip --to data                 # into an empty data folder
node scripts/server.mjs import-data --from ~/Backups/wardrobe.zip --to data --replace       # over an existing wardrobe
node scripts/server.mjs import-data --from ~/Backups/wardrobe.zip --to data --replace --settings apply
node scripts/server.mjs import-data --from ~/Backups/originals.zip --to data                # photo-only file: adds and replaces photos
```

- Every file is verified (size and SHA-256 against the manifest) while it is extracted directly next to the target; nothing is placed until everything checked out.
- `--settings apply` writes the backup's settings to `<root>/.env` (default: the current directory) after the data is in place. There is one group, `ai` (`--settings-groups ai` is the default); it is applied whole or not at all, and only the keys it carries are written (other lines of `.env` stay). If it has secrets, the passphrase is asked for on a terminal or read with `--passphrase-stdin`. A key also set in the process environment wins over `.env` and is reported in `settings.shadowed`.
- A backup whose paths this file system cannot keep apart is refused with `backup_invalid` (`name_collision` in `errors`, exit `2`) before anything is placed, and the staging folder is removed. It happens only with a backup made on another system, for example one holding both `giacca blu.png` and `giacca~1.png`, restored onto a Windows volume that creates 8.3 short names: the backup itself may be sound, so restore it on a volume without 8.3 short names (or on macOS/Linux), rename one of the two files and make a new backup.
- A plain folder works too: `--from <dir>` with a data folder (a clone's `data/`, or the `data/` folder of an unzipped backup).
- The copy is staged in a hidden folder next to the target, `.<data>.import-<timestamp>`, with a small `owner.json` (the process id). If `import-data` is interrupted (killed, a power loss, the desktop app's timeout) that folder stays, as large as the archive; the next `import-data` into the same folder, before checking the free space, and the next server start remove it once the process that made it has ended. A folder without `owner.json` is removed once it is an hour old, one whose `owner.json` is more than seven days old even if its process id now belongs to another program, and one whose `owner.json` exists but cannot be read is left for a later run. A staging folder that holds the `--from` source is never removed, and `<data>.before-import-*` folders never are.

### Desktop app

Tray / menu bar icon › **Settings…** › **Storage** › **Import existing data** › **Import backup file…**. The panel shows what the backup holds and its non-secret settings key by key; tick the AI settings to apply them (not ticked by default) and, when the backup carries keys, enter its passphrase. The app stops its server, imports, applies the settings to its configuration and keychain, and starts again. Over an existing wardrobe it asks you to confirm **Replace**.

### From the web UI (server running)

**Settings** (gear) › **Export and import** › **Restore from a file** (the row at the bottom): **Choose file…**, then **Upload and preview**. The browser uploads it (with its progress) to the server, which extracts and verifies every file into `<data>/.local-backup/import/<id>/` and then deletes the uploaded zip. The card then shows a preview: when and by which Wardrobe version the backup was made, the file counts of the backup and of this computer, the AI mode, the settings it carries (non-secret values in clear, secret names only) with a checkbox to apply them (not ticked by default) and a passphrase field when they include keys. Over an existing wardrobe the box **Replace the whole archive on this computer** must be ticked. **Import the backup** then replaces the archive while the server runs.

- **Preconditions**, checked when you confirm and again right before anything moves: no archive maintenance (another operation is replacing files); **no garment imports still in review** (`import_jobs_pending`: those reference originals the import would remove; finish or discard them first); not the desktop app (`managed_by_desktop`, use its control panel); enough free space for a rollback copy of the current archive.
- The confirmation is bound to the preview: it expires after 10 minutes and works once; if the archive on this computer changed after the preview (`local_changed_after_preview`) nothing is moved, the card shows a new preview and you confirm again (the verified files are reused).
- The swap is transactional (with a journal): a verified rollback copy, one rename per file with a journal record, validation, then the commit. An error before the commit puts the previous archive back byte for byte. After the commit the rollback copy is renamed to the kept `<data>.before-import-<timestamp>` (its name is chosen before the swap and written to the journal, so a crash recovery keeps it under the same name), and the card says where it is. If Wardrobe is killed during the swap, the next start (or any command that writes the archive, such as `bulk-import`) finishes or rolls back the import before anything else; the card then shows the outcome with "The import had not closed properly" and the settings as not applied.
- **`recovery_required`**: the swap failed and putting the previous archive back could not be proven, typically because another program held a file of the data folder open (Windows) or the disk was full. Everything stays on disk as evidence, the journal `<data>/.local-backup/import/restore-journal.json` and the import's folder next to it: do not touch `.local-backup/import/`. Until the recovery succeeds every write to the archive is refused. Close the programs that may hold files in the data folder (an antivirus scan, an image viewer, OneDrive or Dropbox syncing the folder), free some space, then press **Retry recovery** on the card: it runs the same recovery as a restart and answers when it has finished. Restarting Wardrobe works too, and so does any command that writes the archive (`bulk-import`, the CLI), which retries it first; the card notices whoever resolved it. Once it succeeds the card shows the outcome (normally the previous archive, byte for byte), and the backup's settings are never applied. The server log names the cause, codes only (`[local-backup] import recovery failed: EBUSY`). If it keeps failing, see [If the recovery keeps failing](#if-the-recovery-keeps-failing).
- An unreadable coordination state of the archive (a damaged maintenance record) found before anything moved fails the import with the same code, but nothing changed: the card says so, and the staging is removed.
- **Settings** are read (and the passphrase verified: a wrong one changes nothing) before the swap, and written to `<root>/.env` only after the commit. Under `npm run dev` the `.env` write restarts Vite; the outcome is kept in `<data>/.local-backup/import/last-result.json` (never values) and the card shows it again until you close it.
- Shutting the server down stops an upload or an extraction (the partial files are removed); a swap in progress is never interrupted, the shutdown waits for it.
- No resume of an interrupted upload: start again.
- **A verified preview survives a restart**: a Vite restart under `npm run dev` (a `.env` write, a change to the config or to a server script), a restart of `npm run start`, even after a crash. At the first request the server checks the kept files again ("Checking the backup’s archive…", then the preview) and issues a new confirmation: a tab that was already open gets "This preview is no longer valid" once and shows the new preview, with the boxes to tick again. **Cancel** deletes the kept preview at once, also while it is being checked. A preview not confirmed within 24 hours is deleted at the next start. It lives in `<data>/.local-backup/import/<id>/` with a small `staging.json` (owner process, backup id and fingerprints; never a setting value, a key or the confirmation token); a command line `import-data --replace` moves it into `<data>.before-import-<timestamp>` together with the rest of the old data folder.

HTTP API (same origin only, `409 managed_by_desktop` in the desktop app):

| Route | Body | Answer |
| --- | --- | --- |
| `PUT /api/local-backup/import/upload` | the zip (`Content-Type: application/zip` or `application/octet-stream`, `Content-Length` required) | `202 { importId, stage }`; extraction continues in the background |
| `GET /api/local-backup/status` | | `import`: `null` or `{ stage, importId, transfer, preview, result, error }`, stages `uploading`, `extracting`, `verifying`, `ready`, `swapping`, `applying_settings`, `complete`, `failed`, `recovery_required`; after a commit `result.previousArchive` is `null` (an empty archive) or `{ kept, location: "beside_data" \| "inside_data" \| null, name, files, bytes, reason }` (a folder name, never a path; `reason` is `move_failed`, `name_unavailable`, `incomplete` or `missing` when nothing was kept) |
| `POST /api/local-backup/import/confirm` | `{ importId, actionToken, replaceConfirmed, settings: null \| { groups, passphrase } }` | `202 { status: "running", importId }` |
| `POST /api/local-backup/import/cancel` | `{ importId? }` | `{ status: "cancelled" \| "dismissed" \| "idle" }`: drops a staging up to the preview, or dismisses the last outcome |
| `POST /api/local-backup/import/recover` | `{}` | `{ status: "recovered" \| "idle" }` once the recovery a restart runs has finished; `409 recovery_required` while the journal stays, `503 archive_maintenance` while the archive is busy, `409 import_running` during an import |

### If the recovery keeps failing

When neither **Retry recovery** nor a restart resolves the journal, replace the data folder by hand with the server stopped. `import-data` never runs the recovery, so the journal does not block it, and it moves the stuck folder aside intact.

1. Stop the server. Optionally copy the whole data folder somewhere else, as evidence.
2. Read `phase` in `<data>/.local-backup/import/restore-journal.json`:
   - `committed` or `rolled-back`: only the final cleanup failed, and the archive in use is the imported one (`committed`) or the previous one (`rolled-back`). The rollback copy may already be partly deleted, so do not use it: copy the data folder itself to a folder outside it. After a `committed` import the previous archive may already be kept as `<data>.before-import-<timestamp>` (or in `<data>/.local-backup/`); the recovery reports it in the card.
   - any other phase (`prepared`, `swapping`, `rolling-back`): the archive in use may be half replaced. The previous archive, copied and verified before anything moved, is the folder named by `rollbackDirectory` (`<data>/.local-backup/import/<id>/rollback/raw-<uuid>/`): copy it to a folder outside the data folder (`import-data` refuses a source inside the target).
3. `node scripts/server.mjs import-data --from <copy> --to <data> --replace`, or `--from <backup.zip>` to end up with the backup's archive instead. Only the portable archive is taken from the copy. The stuck folder, journal included, moves to `<data>.before-import-<timestamp>`. If `import-data` refuses the copy (exit `2`, an invalid archive), import a backup zip.
4. Start the server.
5. Delete `<data>.before-import-<timestamp>` once you are happy.

### Import of a photo-only file

The same card, commands and panel import a **Solo foto originali** or **Solo foto generate e modificate** file. It holds no items, so it never replaces the archive: it works photo by photo.

- A photo that the wardrobe cites and lacks is **added**; one that is there but different is **replaced**; an identical one is skipped. A photo that no item, outfit or other record uses is not imported, and the preview says how many there are: to create new garments from original photos, unzip the file and use the normal garment import. A reference photo is imported without being cited, unless the wardrobe already has the same one in another format.
- Items, outfits, tags and settings do not change. This also repairs a wardrobe with missing images, which a whole export refuses: import the originals and the generated photos, in either order.
- The previous versions of the replaced photos are kept in `<data>/.local-backup/replaced-photos-<timestamp>/`, with the same paths. To go back, copy them over the current ones with the server stopped; delete the folder when you no longer need it.
- In the web the preview shows **To add**, **To replace**, **Already here** and **Used by no piece**, and the button says what it does (for example **Add 12 photos and replace 3**). On the command line stop the server first, as for any `import-data`; `--replace` is not needed. The JSON line has `"backup": null` and `"photos": { "added", "replaced", "same", "unlinked", "replacedCopies" }`.
- It is refused, changing nothing, while garment imports are in review (`import_jobs_pending`), when the catalogs of this wardrobe cannot be read (import a whole export first) and when there is nothing to add or replace (`photos_nothing`), an empty data folder included.
- Each photo is put in place by a single rename, so after an interruption every photo is either the old one or the new one. An error halfway reports how many were done (`photos_partial`): import the same file again to finish.
- Two side effects of any import, this one included: a `WARDROBE_MODEL_REFERENCE` or `WARDROBE_FACE_REFERENCE` outside the data folder is no longer used (the reference photos in the data folder are), and a `bulk-import --prepare` manifest not applied yet must be prepared again.

## 5. After an import

- **Going back** to the archive an import replaced: stop the server, then `node scripts/server.mjs import-data --from <data>.before-import-<timestamp> --to <data> --replace` (the current archive is then kept in turn). A copy kept inside the data folder (`<data>/.local-backup/<data>.before-import-…`) must first be copied to a folder outside it: `import-data` refuses a source inside the target, and moving it may be impossible when the data folder is on its own volume. A copy of an archive that was already invalid (the preview said so) is refused by `import-data` (exit `2`): import a backup zip instead.
- **Deleting the kept copies**: Wardrobe never deletes them. Each one is as large as the archive it holds, and a later import needs that much free space again for its own rollback copy, so delete them once you no longer need them. Under `npm run dev` they are neither served nor watched by Vite, and `.gitignore` keeps them out of git when the data folder is in the repository.
- The **AI mode** (TEST/PROD) comes from the backup (`ai-mode.json` is part of the archive); check it in Settings › AI.
- Under `npm run dev` a `.env` written by `--settings apply` is picked up at the next start; restart `npm run start` too. (The web import reloads the settings of `npm run start` in place, and Vite restarts on its own.)

## 6. Disk space

| Operation | Free space needed (S = archive size) |
| --- | --- |
| Export to a file | S plus a margin of 5% (at least 64 MiB) on the destination's volume. The hard links take no space. |
| Export from the web | About nothing on the server: the zip is streamed. |
| Import (command line, desktop) | S plus the margin on the target's volume. The previous data is renamed, not copied. |
| Import of a photo-only file | The size of its photos plus, for the ones it replaces, the size of the current versions, which are kept (from the web, also the upload until it is extracted). |
| Import from the web | The upload (S) and its extraction (S) side by side until the zip is deleted, then a rollback copy of the current archive (L) during the swap: at most `max(2S, S + L)` plus the margin, on the data folder's volume. After the import L stays on disk as the kept previous archive until you delete it. |

The commands check the free space first and fail with `insufficient_space` (`requiredBytes`, `availableBytes`) before writing anything. `import-data` first removes the staging folder an interrupted run left next to the target (see [Import from the command line](#command-line-web-installation)), so the space it held counts.

## 7. Command line reference

| Command | Exit codes |
| --- | --- |
| `export-data` | `0` exported · `1` failed (also `archive_changed`, `archive_maintenance`, `insufficient_space`: retry) · `2` usage error, invalid archive, settings or passphrase, no photo to export · `3` the destination exists (use `--force`) |
| `import-data` | `0` imported · `1` failed (target in use, no space, garment imports in review, `photos_partial`) · `2` usage error, invalid or unsupported backup, wrong passphrase, `photos_nothing` · `3` the target already holds a wardrobe (use `--replace`) |
| `backup-inspect` | `0` ok · `1` failed · `2` usage error, invalid backup, wrong passphrase |

Errors are one JSON line on stderr: `{ "error": { "code", "message", "retryable", … } }` (`errors`, `paths` or `invalid` list the details; never a value). `--progress` adds `{ "progress": { "phase", "files", "doneFiles", "bytes", "doneBytes" } }` lines on stderr (phases `scanning`, `writing`, `extracting`, `verifying`, `placing`), at most every 250 ms and at least every 5 s. Run any command with `--help` for every option.

## 8. Zip structure and manual import

```text
wardrobe-backup-20261202-101500.zip     (or wardrobe-originals-…, wardrobe-generated-…: photos and manifest only)
├── data/…                      the portable archive
├── settings/config.json        optional: { "format": "wardrobe-backup-config", "version": 1, "values": { "KEY": "value" } }
├── settings/secrets.json       optional: encrypted envelope (scrypt N=2^17 r=8 p=1, AES-256-GCM)
└── backup.json                 manifest (last entry)
```

To restore without the import command, unzip the file, stop Wardrobe, and use the `data/` folder as your data folder (or `node scripts/server.mjs import-data --from <unzipped>/data --to data`). Without the import command nothing verifies the hashes and the archive generation is not raised, so open tabs may need a reload.

The encrypted secrets can only be read by `import-data --settings apply`, `backup-inspect --passphrase-stdin`, the web import (Settings › Export and import, which writes them to `.env` and never sends them back) and the desktop app.

## 9. Updating from a version with cloud sync

Versions up to 0.4.0 could sync the archive with Google Drive or Cloudflare R2. That is gone: Wardrobe no longer reads, writes or deletes anything there. On every installation, **before** updating and with the old version:

1. Export a complete backup and keep it outside the data folder.
2. If a more recent copy exists only on Drive or R2, restore it on the computer: after the update Wardrobe cannot read it.
3. If a cloud restore was interrupted, let it finish. The new version does not start over one (`legacy_cloud_restore_pending`): it changes nothing and asks you to complete it with the previous version.

At the first start the new version deletes its old connection data, `<data>/.google-drive/` and `<data>/.cloudflare-r2/` (tokens and sync state, never photos); the desktop app also deletes the Drive and R2 secrets from the keychain and their settings from `config.json`, at the next start if those folders were still there. **After** updating:

1. Remove the `GOOGLE_DRIVE_*` and `CLOUDFLARE_R2_*` lines from `.env`: Wardrobe ignores them but does not edit the file on its own.
2. Delete `.google-drive` and `.cloudflare-r2` from old `<data>.before-import-*` folders, if any: they may hold a token.
3. Revoke Wardrobe's access in your Google account settings and delete the API token in the Cloudflare dashboard. The files already in the cloud stay there until you delete them.

Backups made by those versions still import: their cloud settings and credentials are recognised and dropped.
