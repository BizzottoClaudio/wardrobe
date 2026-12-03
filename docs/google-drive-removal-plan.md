# Remove Google Drive, keep Cloudflare R2

## Goal and baseline

Cloudflare R2 is now the only cloud destination. Google Drive (OAuth, sync, restore, the migration bridge to R2, the desktop control-panel section, docs and tests) goes away entirely. Local archive behavior, `import-data`, `r2-export` and every R2 feature stay as they are.

Plan written against HEAD `1fa5516` on `feat/desktop-app`.

Preconditions, checked on 2026-12-02:

- The R2 bucket `wardrobe` (EU, root prefix) holds a complete snapshot identical to the Mac's production archive (79 files, 199.6 MB), published by PC-HOME.
- The Mac's production app has the Drive sync off. `.google-drive/restore/` is empty in both Mac data folders: no interrupted Drive restore.
- PC-HOME still needs the same check before it runs a build without Drive (see step 6).

### What exists today

| Piece | Where | Notes |
| --- | --- | --- |
| Drive server | `scripts/google-drive-{api,auth,client,sync,private-path}.mjs` (~4,900 lines), `scripts/archive-restore.mjs` | OAuth, sync worker, restore manager. `archive-restore.mjs` is Drive-only (`createGoogleDriveArchiveManager`, journal in `.google-drive/restore/`). |
| Shared code that lives in Drive files | `createPrivateFileGuard` (`google-drive-api.mjs:107`), `isSemanticallyEmpty` (`google-drive-sync.mjs`) | Imported by `cloudflare-r2-settings-api.mjs` and `cloudflare-r2-archive.mjs`. |
| Plugin wiring | `scripts/api-plugins.mjs` | `googleDriveApi` comes first because it mounts the private-file guard and `createArchiveAdmissionMiddleware`, which protect every other API. R2 receives `drivePlugin`. |
| Archive coordinator | `scripts/archive-coordinator.mjs` | Gate, leases and `maintenance.json` live in **`.google-drive/archive-coordination/`** (`controlPaths`). Recovery order `["google-drive", "cloudflare-r2"]`; `ensureArchiveRecovered` returns `results["google-drive"]`; admission exempts `/api/google-drive/*`. |
| R2 ↔ Drive bridge | `cloudflare-r2-archive.mjs` `retireDrive`, `cloudflare-r2-sync.mjs` (`drive_disable_failed`, `driveRetiredAt`), `src/cloudflare-r2-storage.{js,jsx}` (migration box, "Ripristina da Google Drive") | Turns the Drive sync off after the first R2 snapshot. |
| Web UI | `src/google-drive-storage.{js,jsx}`, `src/settings-modal.jsx` (provider picker Drive/R2, `useGoogleDriveStorage`, `GoogleDriveOfflineNotice`), `src/App.jsx` (`?googleDrive=` callback) | |
| Desktop | `config.rs` (`GoogleDriveConfig`, `DRIVE_ENV_KEYS`, redirect URI), `secrets.rs` (`GOOGLE_DRIVE_CLIENT_SECRET`), `sidecar.rs` (`drive_env`), `commands.rs` (redirect URI, help topic), `storage.rs` (`.google-drive` counts as non-empty), `windows.rs`, `desktop/src/sections/DriveSection.jsx`, `App.jsx`, `validation.js`, copy in Storage/Remote/R2 sections | |
| Config, docs and tests | `.env.example`, `.gitignore`, `vite.config.mjs` (fs deny), `AGENTS.md`, `README.md`, `desktop/README.md`, `docs/google-drive-*.md`, `docs/mobile-gdrive-integration.md`, `docs/cloudflare-r2-operations.md` §9, `docs/tailscale-remote-access.md`; `test/google-drive-*.test.mjs` (5 files, ~5,250 lines), plus Drive cases in the R2, desktop and standalone tests | |

## Decisions

1. **Move the coordination directory out of `.google-drive/`** to `.archive/coordination/` (private, never archived, denied by Vite like `.cloudflare-r2/`). Keeping it under `.google-drive/` would leave a Drive-named folder that the code needs. At startup, before the first write, the coordinator checks the old `.google-drive/archive-coordination/maintenance.json`: if its PID is alive, it answers `archive_maintenance` (an old-version process is still working). Otherwise it ignores the old file. Everything that takes a lease (web server, CLI, bulk import, desktop sidecar) ships in the same version, so there is no long mixed period.
2. **No Drive restore recovery is kept.** If an interrupted Drive restore journal is found (`.google-drive/restore/restore-journal.json`), recovery fails with an explicit error ("an interrupted Google Drive restore was found: finish it with an earlier version or remove `.google-drive/`"). This replaces ~380 lines of recovery for a case already ruled out on the Mac.
3. **Existing `.google-drive/` folders are left alone.** The code no longer reads them (apart from the two checks above). They stay excluded from the archive, `import-data` and the server like every hidden folder. The user deletes them by hand (step 6).
4. **R2 keeps reading `driveRetiredAt`** in its sync state as an ignored field (state already on disk stays valid), but stops writing and returning it.
5. **Desktop:** the `google_drive` key in `config.json` is dropped on the next save (serde ignores unknown fields: check that `Config` has no `deny_unknown_fields`). At startup the keychain entry `GOOGLE_DRIVE_CLIENT_SECRET` is deleted best-effort, once.
6. **Historical docs** (`docs/*-feature-0N.md`, `*-implementation.md`, `*-plan.md` for desktop and R2) stay as they are: they describe how the code got here. Only user and agent documentation is updated.

## Steps

Each step leaves the suite green and can be its own commit.

### 1. Extract the shared parts (no behavior change)

- `createPrivateFileGuard` → `scripts/private-file-guard.mjs`. It protects `.cloudflare-r2/` and the coordination directory; it no longer defaults to `.google-drive`.
- `isSemanticallyEmpty` → `scripts/archive-store.mjs` (or a small `archive-empty.mjs`). Update the imports in R2.
- New `archiveCorePlugin` (e.g. `scripts/archive-core-api.mjs`) that mounts guard + admission middleware + `ensureArchiveRecovered`, first in `apiPlugins`. `googleDriveApi` stops mounting them.
- Comments in `same-origin.mjs`, `archive-transaction.mjs`, `data-import.mjs`, `server.mjs` that name Drive as the owner of these parts.

Tests: existing ones, plus guard and admission now mounted by the core plugin (`test/standalone-server.test.mjs`, `test/cloudflare-r2-admission.test.mjs`).

### 2. Move the coordination directory

- `controlPaths` → `<data>/.archive/coordination/`, with the old-directory check (decision 1) and the journal check (decision 2).
- Add `.archive/` to the Vite deny list, `.gitignore`, the guard, and the exclusions in `archive-store`/`data-import` (already covered as a hidden folder: verify).
- Recovery order: `["cloudflare-r2"]` only. `ensureArchiveRecovered` returns the R2 result. Remove `setArchiveRecovery` and the Drive default.

Tests: coordinator with the old directory (live PID → maintenance, dead PID → ignored), Drive journal present → error, catalog-busy, R2 shutdown.

### 3. Remove Drive from the server

- Delete `scripts/google-drive-{api,auth,client,sync,private-path}.mjs` and `scripts/archive-restore.mjs`.
- `api-plugins.mjs`: no `googleDriveApi`, no `drivePlugin`.
- `cloudflare-r2-archive.mjs`: remove `retireDrive`, `onFirstCompletedSnapshot` (if nobody else uses it), the `drive` option. `cloudflare-r2-archive-api.mjs`: remove `drivePlugin`.
- `cloudflare-r2-sync.mjs`: remove `drive_disable_failed` and the retry that produces it. `driveRetiredAt` per decision 4.
- `archive-coordinator.mjs`: remove the `/api/google-drive/*` exemption.
- `server.mjs`: comments on `GOOGLE_DRIVE_*` and on the Drive close() wrapper (the wrapper now belongs to R2/core: verify that the drain order before the archive writers stays the same).
- Remove the `/api/google-drive/*` routes; the `drive_sync_retired` (409) answer disappears with them.

Tests: delete `test/google-drive-feature0{2,3,4,5}*.test.mjs` and `test/google-drive-feature03-transport.test.mjs`. Update `cloudflare-r2-archive-api.test.mjs` (retirement cases), `desktop-feature02`, `desktop-feature07`, `feature01-review-regressions`, `standalone-server`.

### 4. Remove Drive from the web UI

- Delete `src/google-drive-storage.{js,jsx}` and the Drive CSS (search `google-drive` in `src/*.css`, plus `public/google-drive.svg` if present).
- `settings-modal.jsx`: the Cloud backup tab shows only the R2 panel (no provider picker). The maintenance and offline notices come from R2 alone (`onDriveMaintenance` → R2 equivalent if one exists, otherwise removed).
- `App.jsx`: remove `?googleDrive=` handling. `?settings=archive&provider=r2` keeps working; `provider` becomes optional.
- `cloudflare-r2-storage.{js,jsx}`: remove the "Migra da Google Drive" box, the "Migrazione completata" notice, the "Ripristina da Google Drive" button (`onOpenDrive`) and `drive_disable_failed`.
- `onboarding.jsx`: copy that mentions Drive.

Tests: UI tests that select the Drive provider.

### 5. Remove Drive from the desktop app

- `config.rs`: `GoogleDriveConfig`, `GoogleDrivePatch`, `DRIVE_ENV_KEYS`, `effective_drive_redirect_uri`, `default_drive_redirect_uri`, `drive_env`; decision 5 for the old key.
- `secrets.rs`: `GOOGLE_DRIVE_CLIENT_SECRET` out of the known names, best-effort startup deletion.
- `sidecar.rs`: stop exporting Drive values. Keep `GOOGLE_DRIVE_` in the stripped environment prefixes (harmless, avoids surprises from an old `setx`).
- `commands.rs`: redirect URI fields, `google-drive` help topic. `storage.rs`: `.google-drive` no longer makes a folder non-empty. `windows.rs`: comments and the OAuth return to the window (verify it is needed only for Drive).
- UI: delete `DriveSection.jsx`, remove it from `App.jsx`, `validation.js`, `api.js`; copy in `StorageSection`, `RemoteSection`, `R2Section`.
- `desktop/scripts/smoke-sidecar.mjs`, `desktop/test-ui/*`, Rust tests.

Check: `cargo test`, desktop UI tests, `npm run desktop` smoke build.

### 6. Docs, configuration and existing installations

- Delete `docs/google-drive-operations.md`, `docs/google-drive-feature-0*.md`, `docs/google-drive-implementation.md`, `docs/mobile-gdrive-integration.md`.
- `AGENTS.md`: Settings section (Cloud backup = R2 only), remove `GOOGLE_DRIVE_*` from the table, the Drive paragraph and the mention in the desktop section; `import-data` no longer lists `.google-drive/`. Same for `README.md` and `desktop/README.md`.
- `docs/cloudflare-r2-operations.md`: intro and §9 "Migrating from Google Drive" removed; §5 "never in the bucket" lists `.archive/` instead of `.google-drive/`. `docs/tailscale-remote-access.md`: Drive mention.
- `.env.example`: remove `GOOGLE_DRIVE_*`.
- Existing installations, by hand after the release:
  - PC-HOME: before the update, check that `.google-drive/restore/` is empty and the Drive sync is off.
  - Every data folder (`data/` of the clone, production and Dev desktop app, PC-HOME): delete `.google-drive/`.
  - Local `.env`: remove `GOOGLE_DRIVE_*`. Revoke the OAuth client in Google Cloud Console and the app's access in the Google account; delete the `Wardrobe` folder on Drive.

## Out of scope

- Changes to R2 behavior (one writer, latest snapshot only, conflicts).
- Choosing which computer writes the bucket: today PC-HOME. When the Mac's production app gets a build with R2, enabling it there means choosing **Usa questo computer** or **Usa Cloudflare R2** (docs/cloudflare-r2-operations.md §8). Wardrobe Dev must not use the same bucket/prefix.

## Verification

- `npm test` and desktop tests green; `git grep -i -E "google.?drive|GOOGLE_DRIVE|drive_sync"` matches only historical docs, the stripped-environment prefix in `sidecar.rs`/`smoke-sidecar.mjs`, and the legacy checks from decisions 1–2.
- Manual: `npm run start` on a copy of real data that still has `.google-drive/` → starts, imports a piece, the R2 backup publishes, `.google-drive/` stays untouched. Desktop app with an old `config.json` holding `google_drive` → starts, and the key disappears after the first save.
