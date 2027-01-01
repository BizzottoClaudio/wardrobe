# Travel: suitcases

Status: **implemented** on `feat/travel-suitcases` (see *As built* at the end for the differences). This document is the spec. It was reviewed adversarially (second agent, Opus 5.5, high effort); the objections and how each was resolved are at the end.

## Goal

Before a trip the user wants to pick, from their wardrobe, every piece they are taking, and then tick each piece off as it actually goes into the bag. A new top-level tab **Travel** holds any number of **suitcases**. A suitcase has a title the user types and a list of wardrobe pieces; each piece in it has a **packed** check that persists.

That is the whole feature. It is a list, not a planner.

What the user gets out of it:

- **What I'm taking**: the suitcase's list.
- **What I still have to put in**: the pieces not yet ticked (filter *To pack*).
- **What is already in the bag**: the ticked pieces (filter *Packed*).

## Baseline (main @ `2d8669c`, v0.4.0)

| Piece | Where | Relevance |
| --- | --- | --- |
| Top-level tabs | `src/App.jsx` `VIEW_TITLES` and `useState("wardrobe")` (l. 52), `src/components/BottomNav.jsx` `VIEWS` (phone), `src/components/AppSidebar.jsx` (desktop, reads `VIEWS`) | Three tabs today: Wardrobe, Overview, Inspo. The current tab is not remembered across reloads. |
| Phone bottom nav | `src/components/mobile-chrome.css` l. 172 `repeat(3, …)`, compact insets l. 204-206 (same on the skin branch, l. 158) | Hard-coded to three columns. |
| Top-actions chip | `src/import-flow.jsx` l. 311-345, `src/App.jsx` l. 672-676 | It is the garment import chip. Without AI setup or during an import it ignores `onIdleActivate`. Page "add" actions belong in the page's own header row. |
| Shared piece picker | `src/components/PiecePicker.jsx`, `shared/piece-selection.mjs` | Full-screen, search + category + tag chips. `minPieces` defaults to 1; unknown items are dropped from the starting selection; errors live in the caller's `footer`; no side panel without `renderPreview`/`footer`. Tracks a `variantId` per piece. |
| Pieces in the client | `src/App.jsx` l. 235-236, 304-305 | `items` = active pieces; `retiredItems` = status `sell`, `donate`, `archived` (`ITEM_STATUSES`, `scripts/import-job-api.mjs` l. 33). |
| Closest API analogue | `scripts/cheat-sheets-api.mjs` | Vite middleware plugin, serialized mutation queue, `atomicJson`, `createArchiveRequestHandler` (per-request lease + recovery). |
| Archive boundary | `scripts/archive-store.mjs` `ARCHIVE_CATALOGS`, shape validator (~l. 588), `isAllowedArchivePath`, `buildArchiveInventory` (l. 117) | The local backup and `import-data` go through this list. |
| Archive maintenance | `scripts/archive-coordinator.mjs` l. 390-395 | `503 { error: { code: "archive_maintenance", retryable: true } }`. |
| Desktop import guard | `desktop/src-tauri/src/storage.rs` `USER_CATALOGS` (l. 135) | Decides whether importing existing data asks before replacing. |
| Deleted pieces | `DELETE /api/wardrobe/items/:id` (`scripts/variant-api.mjs`) | Removes the record; other catalogs keep dangling ids. Outfits: notice in the picker, "will be removed when you save" (`src/outfits.jsx` l. 203-206). |
| UI rule | `docs/shadcn-migration-plan.md` rule 4 | New styling only with Tailwind classes and `src/components/ui/`; no new hand-written CSS (except the custom parts listed in rule 3, which include `BottomNav`). |
| Neumorphic skin | branch `feat/neumorphic-skin`, not on main | The new tab must look right in both skins. |

## Decisions

1. **Tab**: fourth entry **Travel**, after Inspo, Phosphor icon `Suitcase`. Changes: `VIEWS`, `VIEW_TITLES`, bottom-nav grid to four columns and its compact insets (both skins), the sidebar's `aria-label` ("Switch between wardrobe, overview, inspo and travel"), JSDoc view unions, "three destinations" comments.
2. **Suitcase** = `title` (required, trimmed, 1-120 chars) + a set of pieces. No dates, destination, notes or cover image.
3. **A piece is a physical item**, referenced by `itemId` only. Variants are ways of wearing the same item (`docs/variants-v2.md`), irrelevant for packing. No quantity: one record = one garment.
4. The **same piece can be in several suitcases**, each with its own packed state.
5. **Packed** is a boolean per (suitcase, piece), stored server-side in the archive: it survives reloads, is the same on phone and desktop, and is in every backup.
6. Removing a piece from a suitcase forgets its packed state; adding it back starts unpacked.
7. **Retired pieces** (`sell`, `donate`, `archived`) stay in the suitcase as normal rows with a small status badge, count toward the totals, and open in the item viewer. They exist physically, so they can be packed.
8. **Deleted pieces** (in neither `items` nor `retiredItems`) are hidden from the rows and the counts; the suitcase shows "N pieces are no longer in your wardrobe". Like outfits, the picker repeats the notice and saving removes them. No separate "Remove them" action.
9. **Remembering where you are**: the current tab and the open suitcase id live in `sessionStorage`, so a phone reload or screen lock returns to the same suitcase. Opening a suitcase pushes a history entry, so the back gesture closes it instead of leaving the app. Both reset when the archive generation changes.
10. **Out of scope**: trip dates, destinations, weather, AI suggestions, adding a whole outfit, quantities, non-wardrobe items (toothbrush, charger), templates or duplicating, sharing/export, "in N suitcases" on the item viewer, search across suitcases, "unpack all".

## Data model

New catalog `data/suitcases.json`. Missing file or `[]` = no suitcases (a 0-byte file is invalid and marks the archive invalid, like any catalog).

```json
[
  {
    "id": "2f6c0b8e-6d0a-4f3e-9c1a-0b4c7d8e9f10",
    "title": "Lisbon, January",
    "createdAt": "2026-12-29T10:00:00.000Z",
    "updatedAt": "2026-12-29T10:05:00.000Z",
    "pieces": [
      { "itemId": "import-…", "packed": false },
      { "itemId": "import-…", "packed": true }
    ]
  }
]
```

- `id`: server-generated UUID. `itemId`: any string the archive validator accepts for an id (≤512 chars, no NUL/newline), **not** the cheat-sheet `SAFE_ID` regex; on add it must exist in `library.json` (any status). Unique within a suitcase.
- `updatedAt` changes on create, rename and piece add/remove, **not** on a tick.
- Limits: 200 suitcases, 1000 pieces per suitcase.
- Order: the UI groups by category and sorts by name inside a group, so the stored order carries no meaning.
- No media: no `ARCHIVE_MEDIA_ROOTS` entry, no asset routes.
- **The file is created on the first write only** (never at startup, never by fixtures that do not test suitcases). An archive from a user who never opens Travel stays readable by older builds (see *Compatibility*). Deleting the last suitcase writes `[]`; the file is not removed (no special case).

## API

New plugin `scripts/suitcases-api.mjs`, registered in `scripts/api-plugins.mjs`. Same skeleton as `cheat-sheets-api.mjs` (archive request handler, serialized mutation queue, `atomicJson`, busy-catalog passthrough) **without** the startup preflight: suitcases have no background jobs, and each request's lease already runs the archive recovery.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/suitcases` | | full records, `createdAt` newest first |
| `POST /api/suitcases` | `{ title }` | `201 { suitcase }`, empty `pieces` |
| `PATCH /api/suitcases/:id` | `{ title }` | `{ suitcase }` |
| `DELETE /api/suitcases/:id` | | `{ deleted: true }` |
| `POST /api/suitcases/:id/pieces` | `{ add: [itemId…], remove: [itemId…] }` | `{ suitcase }`. Additions must exist in the library; already-present additions and unknown removals are no-ops. |
| `PATCH /api/suitcases/:id/pieces/:itemId` | `{ packed: boolean }` | `{ itemId, packed }` only. `:itemId` is URL-encoded. |

The list returns full records (worst case 200 × 1000 small objects) so cards can show thumbnails, and the client computes the counts against `items`/`retiredItems`; a server-side count would include deleted pieces. There is no `GET /:id`.

**Concurrency** (phone ticking while the desktop picker is open, both over Tailscale):

- The diff is computed by the client as *picker starting selection* vs *confirmed selection*, so it never touches pieces the picker did not show, and it merges with ticks from another device without a revision check.
- A tick is idempotent and last-write-wins per piece, the right semantics for a checkbox.
- The toggle returns only the piece, and the client applies only that piece. On the client, mutations of one suitcase go through a small per-suitcase queue, so a fast run of ticks cannot be undone by an out-of-order response.
- The other device refreshes the list on `visibilitychange`/`focus`. No polling.

**Errors**: `400` invalid title, ids or limits; `404` unknown suitcase or piece; `503 archive_maintenance` (existing handler); `503` busy catalog with the standard retry message; `409` for a damaged catalog (existing handler).

## Archive, backup, sync

- `ARCHIVE_CATALOGS` gets `"suitcases.json"`; the validator gets a `suitcases.json` branch: array of records, `id` valid id, `title` string ≤120, `createdAt`/`updatedAt` strings, `pieces` array ≤1000 of `{ itemId: valid id, packed: boolean }` with unique `itemId`s, no other keys.
- `desktop/src-tauri/src/storage.rs` `USER_CATALOGS` gets it (array type `[&str; 4]` → `[&str; 5]`). It changes nothing today, since the guard already stops on a non-empty `library.json`, but keeps the list complete.
- Everything that iterates `ARCHIVE_CATALOGS` (Local backup export/import, `import-data`, `isSemanticallyEmpty`, which already treats `[]` as empty) picks it up with no further code.
- After any restore the Travel view remounts through the existing archive key, and its `sessionStorage` suitcase id is dropped with the generation change.

### Compatibility with older builds

- An older build **refuses** a local `.zip` that contains `suitcases.json` ("outside the archive allowlist", shown as an invalid backup). Safe, but the message is not explicit.
- An older build working on a data folder that **already holds** `suitcases.json` **silently drops it**: its inventory lists only the catalogs it knows, so its own local backups and its `import-data` (which the desktop app's **Import existing data…** runs) do not carry suitcases.
- Mitigations: the file exists only for users who created a suitcase; the desktop app ships in the same release as the web feature; the release note says "suitcases are kept only by this version and newer; do not back up or import this data folder with an older build".

## UI

Built from `src/components/ui/` (`card`, `checkbox`, `progress`, `toggle-group`, `dialog`, `alert-dialog`, `dropdown-menu`, `empty`, `button`, `input`) plus Tailwind classes. **No new hand-written stylesheet.** The only CSS edit is the bottom-nav grid in `mobile-chrome.css`, a custom part allowed by rule 3. This also keeps the neumorphic skin's class-ownership test green, since no new legacy class is introduced.

### Travel tab: suitcase list

- The page header row has **New suitcase** (not the global top-actions chip, which stays "Add clothes" on Travel).
- *Superseded by N1 ([docs/tinder-ui/DECISIONI.md](tinder-ui/DECISIONI.md)): Overview and its sub-entries are gone (Outfits and Cheat sheets are pages, Pieces a view of Wardrobe), New suitcase is the page's one primary in the page header, and Add clothes stays on Wardrobe only, with a photo dropped on the window importing from any page.*
- Cards: title, "7 / 12 packed", progress bar, up to 4 thumbnails. Tap opens the suitcase.
- Empty state (`empty`): "Plan what you take on a trip." + **New suitcase**.
- **New suitcase** opens a dialog with the title field; the save button is disabled while the request runs (no double creation on a slow connection); on success the new suitcase opens, and its empty state offers **Add pieces**.

### Suitcase view

- Back arrow to the list; title editable in place (`EditableTitle`); overflow menu with **Delete suitcase** (`alert-dialog`).
- "7 of 12 packed" + progress bar.
- Filter **All · To pack · Packed** (`toggle-group`, not persisted). A piece ticked or unticked while a filter is active **stays visible** until the filter is chosen again, so a mis-tap is undone in place.
- Rows grouped by wardrobe category (`src/categories.js` order), sorted by name: thumbnail of the default variant, name, status badge for retired pieces, large checkbox. **The whole row toggles packed**; a small info button opens the existing item viewer. Ticked rows dim. Tap targets ≥44 px.
- A tick is applied at once; on failure it reverts and the row shows an inline error with **Retry** (the app has no mounted toast).
- Deleted-pieces notice (decision 8).
- **Add pieces** opens `PiecePicker`:
  - `items` = active pieces + the retired pieces already in this suitcase (otherwise the picker would drop them and the save would remove them);
  - `initialSelection` = the suitcase's known pieces; `minPieces={0}`, `maxPieces={1000}`;
  - `notice` for deleted pieces ("will be removed when you save");
  - `footer` with the save error line (the picker keeps itself open on a rejected `onConfirm`);
  - no confirmation for removing packed pieces: adding one back is one tap.
  On confirm the client sends `add` = confirmed − starting, `remove` = starting − confirmed + deleted pieces.

### PiecePicker change

One new prop, `showVariants` (default `true`). With `false` the picker hides variant thumbnails; `onConfirm` still yields `{ itemId, variantId }` and the Travel caller ignores `variantId`. Outfits and cheat sheets are unchanged.

### Skins

Built on `ui/` components, Travel inherits both skins' rules for them. Remaining skin work: the four-column bottom nav in the skin's `mobile-chrome.css`, and a visual check of the new pages in both skins. If `feat/neumorphic-skin` merges first, the implementation branch starts from there; otherwise the skin branch picks up the bottom-nav change when it rebases.

## Implementation phases

1. **Backend + archive**: `suitcases-api.mjs`, allowlist and validator, `USER_CATALOGS`.
   Tests: `test/suitcases-api.test.mjs` (CRUD, title rules, diff semantics and no-ops, toggle idempotence and its minimal response, deleted and retired items, limits, ticks racing a diff, maintenance `503`, file created on first write only); validator cases; local backup round-trip with a suitcase (fixtures that test it add the file, the others do not); `storage.rs` unit test.
2. **UI**: tab wiring, four-column nav, list, suitcase view, picker prop, client API and per-suitcase queue, `sessionStorage` + history entry, refresh on focus. Manual check at desktop and phone widths, both skins.
3. **Docs and release**: README feature list, AGENTS.md (catalog and API in one line), release note on compatibility, desktop build in the same release.

## Acceptance

- Create "Lisbon", add 10 pieces, tick 4, reload: still 4 ticked, "4 / 10 packed" on the card.
- On the phone, lock the screen in a suitcase and unlock: the same suitcase is open. Back gesture returns to the list.
- Tick 5 pieces quickly on a slow connection: all 5 end up ticked on screen and on the server.
- Tick on the phone while the desktop picker is open, then add 2 pieces on desktop: both the tick and the additions survive.
- Mark a packed piece "donate": it stays, ticked, with its badge. Delete another piece: the notice appears, the counts exclude it, saving the picker removes it.
- Without any AI key configured, a suitcase can be created and used.
- Local backup export → import into an empty data folder: suitcases and ticks identical.
- An archive with no suitcases produces no `suitcases.json`.
- Outfits and cheat sheets pickers unchanged.

## Open question for the user

"Posso sapere cosa ho, cosa non ho": this spec reads it as "what is in the suitcase, what is still to pack". If it also means "things I need but do not own" (or a toothbrush), that is a second kind of entry (free text, or a wishlist piece), deliberately left out until confirmed.

## As built: differences from the spec

- **Unknown pieces are checked before they count as deleted.** An open page does not know a piece imported on another device: Travel reads the wardrobe again first, and only ids still unknown get the notice and are removed on save.
- **The back gesture closes the panel on top first** (item sheet, picker with its unsaved-changes question), then the suitcase.
- **The current tab survives an archive import**, as before; only the open suitcase id is dropped.
- **Edit pieces** replaces **Add pieces** once the suitcase has some, since the picker also removes them.
- A damaged `suitcases.json` answers `409` from the API itself and is never overwritten.

## Adversarial review: objections and resolutions

| # | Sev. | Objection | Resolution |
| --- | --- | --- | --- |
| 1 | major | "What I have / don't have" may not mean the packed filter. | Kept the reading, stated in *Goal*; asked as an open question. |
| 2 | major | "New suitcase" in the import chip breaks without AI setup and during imports. | Moved to the page header row. |
| 3 | major | Picker: `minPieces` 1, no pre-save hook, no error surface without a footer. | `minPieces={0}`, `maxPieces`, footer; dropped the packed-removal confirm. |
| 4 | major | Outfits have no "Remove them"; the picker drops unknown items; retired ≠ deleted. | Decisions 7-8; diff vs starting selection; retired pieces passed to the picker. |
| 5 | major | Full-suitcase toggle responses race and untick pieces. | Toggle returns the piece only; per-suitcase client queue. |
| 6 | major | Old builds silently drop `suitcases.json`, not only refuse it. | *Compatibility* rewritten; file created on first write; same-release desktop. |
| 7 | major | New `travel.css` breaks rule 4 and the CSS layer test. | `ui/` + Tailwind only. |
| 8 | major | Reload or back gesture loses the place on the phone. | Decision 9. |
| 9 | major | Bottom nav hard-coded to three columns; stale labels. | Decision 1. |
| 10 | minor | Maintenance is `503`, not `409`. | Errors fixed. |
| 11 | minor | A 0-byte catalog is invalid. | "Missing file or `[]`". |
| 12 | minor | No toast in the app. | Inline row error with Retry. |
| 13 | minor | Server counts disagree with the view. | Full records, client-side counts, no `GET /:id`. |
| 14 | minor | Startup preflight not needed. | Dropped. |
| 15 | minor | `packedAt`/`addedAt` unused; order undefined. | Dropped; order by category then name. |
| 16 | minor | Ticks reorder the list; double creation. | `createdAt` order, ticks do not touch `updatedAt`; button disabled in flight. |
| 17 | minor | Rows vanish under a filter; thumbnail tap target. | Rows stay until the filter changes; whole row toggles, info button opens the viewer. |
| 18 | minor | Other device goes stale. | Refetch on focus/visibility. |
| 19 | minor | Skin class-ownership test fails on new classes. | Avoided by the `ui/`-only rule. |
| 20 | minor | Cheat-sheet `SAFE_ID` is stricter than library ids. | Validator id rule; URL-encoded path. |
| 21 | minor | `USER_CATALOGS` rationale wrong. | Reason corrected, entry kept. |
