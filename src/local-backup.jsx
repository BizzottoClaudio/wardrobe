import { useEffect, useId, useRef, useState } from "react";
import { Camera, CaretDown, DownloadSimple, FileZip, Sparkle, SpinnerGap, UploadSimple } from "@phosphor-icons/react";
import {
  EXPORT_CHOICES, LOCAL_BACKUP_ERROR_COPY, formatArchiveSummary, formatBackupBytes, formatImportDate, importGroupLabel, importGroupReason, photoImportAction, presentLocalBackupError,
} from "./local-backup.js";
import { TransferBar } from "./transfer-progress.jsx";
import "./local-backup.css";

/** The picture of each export choice: the one file, the camera's photos, the generated ones. */
const CHOICE_ICONS = { all: FileZip, originals: Camera, generated: Sparkle };

function ExportResult({ exported }) {
  if (!exported) return null;
  return (
    <p className="local-backup-success">
      Download started: {formatArchiveSummary(exported)} in a {formatBackupBytes(exported.zipBytes)} file
      {exported.settings ? ", with the AI settings" : ""}. The browser shows the progress; open the file again with “Restore from a file”.
    </p>
  );
}

function ExportError({ error }) {
  if (!error) return null;
  return (
    <div className="local-backup-alert">
      <p>{error.message}</p>
      {error.problems.length > 0 && (
        <ul className="local-backup-problems" aria-label="Archive problems">
          {error.problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}
      {error.moreProblems > 0 && <p className="local-backup-more">…and {error.moreProblems} more.</p>}
    </div>
  );
}

/** One line that opens on a note: technical details stay closed until looked for. */
function Disclosure({ summary, children }) {
  return (
    <details className="local-backup-disclosure">
      <summary>
        <span>{summary}</span>
        <CaretDown size={13} className="local-backup-disclosure__caret" aria-hidden="true" />
      </summary>
      <div className="local-backup-disclosure__body">{children}</div>
    </details>
  );
}

/** The export: three tiles to compare at a glance, the AI settings, one Export button. */
function ExportCard({ controller, snapshot }) {
  const id = useId();
  const [content, setContent] = useState("all");
  const [settings, setSettings] = useState(false);
  const all = content === "all";
  const status = snapshot.status;
  const maintenance = status?.maintenance.active === true;
  const running = status?.export.running === true;
  const busy = snapshot.busy === "export";
  const disabled = busy || maintenance || running || !status;
  const summary = status?.archive ? formatArchiveSummary(status.archive) : status ? "size not available" : "reading the archive…";

  return (
    <section className="local-backup-export" aria-labelledby={`${id}-title`}>
      <header className="local-backup-intro">
        <h2 id={`${id}-title`}>Export</h2>
        <p>One <code>.zip</code> file to keep wherever you like <span className="local-backup-summary">· {summary}</span></p>
      </header>
      <fieldset className="local-backup-tiles" disabled={busy}>
        <legend className="sr-only">What to export</legend>
        {EXPORT_CHOICES.map((choice) => {
          const Icon = CHOICE_ICONS[choice.id];
          const checked = content === choice.id;
          return (
            <label key={choice.id} className="local-backup-tile" data-checked={checked || undefined}>
              <input
                type="radio"
                className="sr-only"
                name={`${id}-content`}
                value={choice.id}
                checked={checked}
                aria-labelledby={`${id}-${choice.id}-label`}
                aria-describedby={`${id}-${choice.id}-hint`}
                onChange={() => setContent(choice.id)}
              />
              <Icon size={24} weight={checked ? "fill" : "regular"} className="local-backup-tile__icon" aria-hidden="true" />
              <strong id={`${id}-${choice.id}-label`}>{choice.label}</strong>
              <small id={`${id}-${choice.id}-hint`}>{choice.hint}</small>
            </label>
          );
        })}
      </fieldset>
      <div className="local-backup-export-row">
        {all && (
          <label className="local-backup-option">
            <input type="checkbox" checked={settings} disabled={busy} onChange={(event) => setSettings(event.target.checked)} />
            <span>Include AI settings <span className="local-backup-aside">never your keys</span></span>
          </label>
        )}
        <div className="local-backup-actions">
          <button
            type="button"
            className="primary-button"
            disabled={disabled}
            aria-busy={busy}
            aria-describedby={maintenance ? `${id}-maintenance` : undefined}
            onClick={() => void controller.exportBackup({ content, settings: all && settings })}
          >
            {busy ? <SpinnerGap size={14} className="local-backup-spinner" aria-hidden="true" /> : <DownloadSimple size={14} aria-hidden="true" />}
            {busy ? "Preparing the file…" : "Export"}
          </button>
        </div>
      </div>
      {maintenance && (
        <p className="local-backup-working" id={`${id}-maintenance`}>
          The archive is under maintenance (a restore is running): export unlocks as soon as it finishes.
        </p>
      )}
      {running && !busy && !maintenance && <p className="local-backup-working">An export is running: wait for the download to finish.</p>}
      <div className="local-backup-outcome" aria-live="polite" role="status">
        <ExportResult exported={snapshot.exported} />
        <ExportError error={snapshot.exportError} />
      </div>
      <div className="local-backup-disclosures">
        <Disclosure summary="What is left out, and where to keep the file">
          <p>Garments still in review in an import are left out. API keys are never downloaded through the browser: the AI settings bring the provider and the models only.</p>
          <p>Keep a copy away from this computer too: if the disk breaks, a backup on the same disk does not help.</p>
        </Disclosure>
        <Disclosure summary="Command line">
          <p>To include the API keys, encrypted with a passphrase: <code>npm run export-data -- --to &lt;file.zip&gt; --secrets</code>, or the desktop app.</p>
          <p>
            With the server stopped you can also import with <code>node scripts/server.mjs import-data --from &lt;file.zip&gt; --to data --replace</code>.
            Every step is in <code>docs/local-backup-operations.md</code>.
          </p>
        </Disclosure>
      </div>
    </section>
  );
}

const STAGE_LABELS = {
  uploading: "The server is receiving the file…",
  extracting: "Extracting and checking the backup’s files…",
  verifying: "Checking the backup’s archive…",
  swapping: "Importing into the archive…",
  applying_settings: "Applying the settings…",
};

const DECISION_COPY = {
  to_empty: "There is no data on this computer: the backup’s archive will take its place.",
  equivalent: "The backup holds the same pieces, outfits and photos as this computer.",
  different: "The backup and this computer hold different archives.",
  local_invalid: "The archive on this computer is damaged or incomplete: the backup will replace it.",
};

/** What a photo-only file would do here, when it is not the plain "add and replace". */
function photoDecisionCopy(preview) {
  if (preview.decision === "local_invalid") return "The archive on this computer cannot be read: import a complete export first.";
  if (preview.decision !== "photos_nothing") return "The pieces, outfits and tags on this computer do not change.";
  return preview.local.populated
    ? "Nothing to import: the photos in this file are already here, or no piece uses them."
    : "This file holds photos only: import a complete export first.";
}

/** The preview of a photo-only file: counts instead of a whole archive to replace. */
function PhotoPreview({ controller, snapshot, current }) {
  const id = useId();
  const preview = current.preview;
  const busy = snapshot.importBusy;
  const photos = preview.photos;
  return (
    <div className="local-backup-preview" role="group" aria-labelledby={`${id}-title`}>
      <strong id={`${id}-title`}>{preview.backup.content === "originals" ? "Preview: original photos only" : "Preview: generated and edited photos only"}</strong>
      <dl className="local-backup-facts">
        <div><dt>Created</dt><dd>{formatImportDate(preview.backup.createdAt) || "—"} · Wardrobe {preview.backup.appVersion} ({preview.backup.source})</dd></div>
        <div><dt>In the file</dt><dd>{formatArchiveSummary(preview.backup)}</dd></div>
        {photos && preview.local.populated && (
          <>
            <div><dt>To add</dt><dd>{photos.add}</dd></div>
            <div><dt>To replace</dt><dd>{photos.replace}{photos.replace > 0 ? " (the current versions are kept)" : ""}</dd></div>
            <div><dt>Already here</dt><dd>{photos.same}</dd></div>
            {photos.unlinked > 0 && <div><dt>Used by no piece</dt><dd>{photos.unlinked} (not imported)</dd></div>}
          </>
        )}
      </dl>
      <p>{photoDecisionCopy(preview)}</p>
      {preview.blockers.map((code) => <p key={code} className="local-backup-alert" role="status">{BLOCKER_COPY[code] || code}</p>)}
      <div className="local-backup-actions">
        <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void controller.cancelImport()}>Cancel</button>
        <button type="button" className="primary-button" disabled={Boolean(busy) || preview.decision !== "photos" || preview.blockers.length > 0} aria-busy={busy === "confirm"} onClick={() => void controller.confirmImport({ replaceConfirmed: false, groups: [], passphrase: null })}>
          {busy === "confirm" ? "Starting the import…" : photoImportAction(photos ?? {})}
        </button>
      </div>
    </div>
  );
}

/** The outcome of a photo-only import. */
function PhotoOutcome({ photos }) {
  return (
    <>
      <p>
        Photos imported: {photos.added} added, {photos.replaced} replaced, {photos.same} already here
        {photos.unlinked > 0 ? `, ${photos.unlinked} used by no piece and so left out` : ""}.
      </p>
      {photos.replacedCopies && <p>The previous versions are in the data folder, in <code>.local-backup/{photos.replacedCopies}</code>: delete the folder when you no longer need it.</p>}
    </>
  );
}

const BLOCKER_COPY = {
  import_jobs_pending: "Some garment imports are still in review: finish or cancel them before restoring the backup.",
  archive_maintenance: "The archive is under maintenance: try again in a moment.",
  recovery_required: "An earlier operation on the archive did not close properly: restart Wardrobe.",
};

const AI_MODE_LABELS = { prod: "PROD", test: "TEST" };

function Progress({ label, loaded = null, total = null }) {
  const known = Number.isFinite(loaded) && Number.isFinite(total) && total > 0;
  const bytes = known ? `${formatBackupBytes(loaded)} of ${formatBackupBytes(total)}` : null;
  return (
    <TransferBar
      label={label}
      value={known ? Math.min(loaded, total) : null}
      max={known ? total : undefined}
      valueText={bytes ?? undefined}
      line={`${label}${known ? ` · ${bytes}` : ""}`}
    />
  );
}

/** An error from the controller (already presented) or from the import status (as the server sent it). */
function ImportError({ error }) {
  if (!error) return null;
  return <ExportError error={Array.isArray(error.problems) ? error : presentLocalBackupError(error)} />;
}

/** The preview of an uploaded backup and the user's choice. */
function ImportPreview({ controller, snapshot, current }) {
  const id = useId();
  const preview = current.preview;
  const [replace, setReplace] = useState(false);
  const [groups, setGroups] = useState([]);
  const [passphrase, setPassphrase] = useState("");
  const busy = snapshot.importBusy;
  const backupGroups = preview.settings?.groups || [];
  const chosen = groups.filter((group) => backupGroups.some((item) => item.id === group && item.available));
  const needsPassphrase = backupGroups.some((item) => chosen.includes(item.id) && item.secretNames.length > 0);
  const blocked = Boolean(busy) || (preview.local.populated && !replace) || (needsPassphrase && !passphrase);

  // A refused passphrase is typed again; a new preview (new token) resets nothing else.
  useEffect(() => { if (snapshot.importError?.code === "passphrase_invalid") setPassphrase(""); }, [snapshot.importError]);

  const toggle = (group, on) => setGroups((list) => (on ? [...new Set([...list, group])] : list.filter((item) => item !== group)));
  const submit = async () => {
    const sent = await controller.confirmImport({ replaceConfirmed: replace, groups: chosen, passphrase: needsPassphrase ? passphrase : null });
    if (sent) setPassphrase("");
  };

  return (
    <div className="local-backup-preview" role="group" aria-labelledby={`${id}-title`}>
      <strong id={`${id}-title`}>Backup preview</strong>
      <dl className="local-backup-facts">
        <div><dt>Created</dt><dd>{formatImportDate(preview.backup.createdAt) || "—"} · Wardrobe {preview.backup.appVersion} ({preview.backup.source})</dd></div>
        <div><dt>In the backup</dt><dd>{formatArchiveSummary(preview.backup)}{preview.backup.aiMode ? ` · AI mode ${AI_MODE_LABELS[preview.backup.aiMode] || preview.backup.aiMode}` : ""}</dd></div>
        <div><dt>On this computer</dt><dd>{preview.local.populated ? formatArchiveSummary(preview.local) : "no data"}</dd></div>
      </dl>
      <p>{DECISION_COPY[preview.decision] || DECISION_COPY.different}</p>

      {preview.blockers.map((code) => <p key={code} className="local-backup-alert" role="status">{BLOCKER_COPY[code] || code}</p>)}

      {preview.settings && (
        <fieldset className="local-backup-settings" disabled={Boolean(busy)}>
          <legend>Settings in the backup</legend>
          <p className="local-backup-hint">Choose which ones to apply here (they are written to the <code>.env</code> file after the import).</p>
          {backupGroups.map((group) => (
            <div key={group.id} className="local-backup-group">
              <label className="local-backup-option">
                <input type="checkbox" checked={chosen.includes(group.id)} disabled={!group.available} onChange={(event) => toggle(group.id, event.target.checked)} />
                <span>
                  {importGroupLabel(group.id)}
                  {group.blockedReason ? <em className="local-backup-blocked"> — cannot be applied: {importGroupReason(group.blockedReason)}</em> : null}
                </span>
              </label>
              <ul className="local-backup-values">
                {Object.entries(group.config).map(([key, value]) => <li key={key}><code>{key}</code> = <code>{value}</code></li>)}
                {group.secretNames.map((name) => <li key={name}><code>{name}</code> (secret, encrypted)</li>)}
              </ul>
            </div>
          ))}
          {needsPassphrase && (
            <label className="local-backup-passphrase" htmlFor={`${id}-passphrase`}>
              <span>Secrets passphrase</span>
              <input id={`${id}-passphrase`} type="password" autoComplete="off" spellCheck={false} value={passphrase} onChange={(event) => setPassphrase(event.target.value)} />
            </label>
          )}
        </fieldset>
      )}

      {preview.local.populated && (
        <label className="local-backup-option">
          <input type="checkbox" checked={replace} disabled={Boolean(busy)} onChange={(event) => setReplace(event.target.checked)} />
          <span>
            Replace the whole archive on this computer ({formatArchiveSummary(preview.local)}) with the backup. Wardrobe keeps a copy
            of the current archive next to the data folder (or inside it, when it cannot): the import’s outcome says where, or that it was not possible.
          </span>
        </label>
      )}

      <div className="local-backup-actions">
        <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void controller.cancelImport()}>Cancel</button>
        <button type="button" className="primary-button" disabled={blocked} aria-busy={busy === "confirm"} onClick={() => void submit()}>
          {busy === "confirm" ? "Starting the import…" : "Import the backup"}
        </button>
      </div>
    </div>
  );
}

/** "Retry recovery": the recovery a restart would run, on demand. */
function RecoverButton({ controller, snapshot }) {
  const busy = snapshot.importBusy === "recover";
  return (
    <div className="local-backup-actions">
      <button type="button" className="primary-button" disabled={Boolean(snapshot.importBusy)} aria-busy={busy} onClick={() => void controller.recoverImport()}>
        {busy && <SpinnerGap size={14} className="local-backup-spinner" aria-hidden="true" />}
        {busy ? "Recovering…" : "Retry recovery"}
      </button>
    </div>
  );
}

/** Where the archive replaced by a committed import was kept, or that it could not be. */
function PreviousArchiveNote({ previous }) {
  if (!previous) return null;
  if (!previous.kept) return <p>A copy of the previous archive could not be kept.</p>;
  return previous.location === "inside_data"
    ? <p>The previous archive is kept in the data folder, in <code>.local-backup/{previous.name}</code>: delete the folder when you no longer need it.</p>
    : <p>The previous archive is kept next to the data folder, in <code>{previous.name}</code>: delete the folder when you no longer need it.</p>;
}

/** A failure before anything moved, or a swap rolled back in place, whose coordination state could not be read or closed. */
const COORDINATION_FAILED = "The import failed and the archive on this computer has not changed, but the archive’s coordination state could not be read or closed properly. If it happens again, restart Wardrobe.";
const IMPORT_FAILED = "The import failed. The archive on this computer has not changed.";

/** The failure of an import as the status reports it: the panel's copy for a known code. */
function importFailureCopy(error) {
  if (error?.code === "recovery_required") return COORDINATION_FAILED;
  return LOCAL_BACKUP_ERROR_COPY[error?.code] || IMPORT_FAILED;
}

function ImportOutcome({ controller, snapshot, current }) {
  const result = current.result;
  const settings = result?.settings;
  if (current.stage === "recovery_required") {
    return (
      <div className="local-backup-alert" role="status">
        <p>
          The import stopped and Wardrobe could not prove the return to the previous archive. The import’s files are
          kept aside as evidence, and changes to the archive are blocked until the recovery closes.
        </p>
        <p>
          Close the programs that may hold files in the data folder open (antivirus, image viewers, OneDrive or Dropbox),
          check the free disk space, then try again. Restarting Wardrobe retries the recovery too.
        </p>
        <RecoverButton controller={controller} snapshot={snapshot} />
      </div>
    );
  }
  if (current.stage === "failed" && !result) {
    return (
      <div className="local-backup-alert" role="status">
        <p>{importFailureCopy(current.error)}</p>
        {current.error?.photos && <p>{current.error.photos.added + current.error.photos.replaced} of {current.error.photos.total} photos went in.</p>}
        {Array.isArray(current.error?.errors) && current.error.errors.length > 0 && (
          <ul className="local-backup-problems">{current.error.errors.slice(0, 20).map((line) => <li key={line}>{line}</li>)}</ul>
        )}
        <div className="local-backup-actions"><button type="button" className="secondary-button" disabled={Boolean(snapshot.importBusy)} onClick={() => void controller.cancelImport()}>Close</button></div>
      </div>
    );
  }
  const committed = result?.outcome === "committed";
  return (
    <div className={committed ? "local-backup-success" : "local-backup-alert"} role="status">
      {committed && result.photos ? <PhotoOutcome photos={result.photos} /> : committed
        ? <p>Backup imported{result.backup ? `: ${formatArchiveSummary(result.backup)}` : ""}{result.completedAt ? ` · ${formatImportDate(result.completedAt)}` : ""}.</p>
        : <p>The import stopped and was rolled back: the archive on this computer is the one from before.</p>}
      {result?.recoveredAfterCrash && <p>The import had not closed properly: Wardrobe finished it with the automatic recovery.</p>}
      {committed && <PreviousArchiveNote previous={result.previousArchive} />}
      {settings && (
        <ul className="local-backup-values">
          {settings.applied.map((group) => <li key={`a-${group}`}>{importGroupLabel(group)}: applied</li>)}
          {settings.skipped.map((item) => <li key={`s-${item.group}`}>{importGroupLabel(item.group)}: not applied ({importGroupReason(item.reason)})</li>)}
          {settings.shadowed.length > 0 && <li>The values from the process environment stay in use for: {settings.shadowed.join(", ")}</li>}
        </ul>
      )}
      <div className="local-backup-actions"><button type="button" className="secondary-button" disabled={Boolean(snapshot.importBusy)} onClick={() => void controller.cancelImport()}>Close</button></div>
    </div>
  );
}

/**
 * "Restore from a file": the web import (docs/local-backup-feature-06.md), a
 * row always in view under the export. File → upload with progress →
 * server-side extraction and verification → preview → confirmation → swap →
 * outcome, all inside the row. The command line import stays documented for
 * a stopped server.
 */
export function LocalBackupRestoreCard({ controller, snapshot }) {
  const id = useId();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const status = snapshot.status;
  const current = status?.import || null;
  const uploading = snapshot.importBusy === "upload";
  const maintenance = status?.maintenance.active === true;
  const working = current && ["uploading", "extracting", "verifying", "swapping", "applying_settings"].includes(current.stage);
  const canUpload = !current || !["uploading", "extracting", "verifying", "ready", "swapping", "applying_settings", "recovery_required"].includes(current.stage);
  const choosing = canUpload && !uploading;
  const locked = maintenance || Boolean(snapshot.importBusy) || !status;
  // An upload refused because a journal is still on disk (a swap whose cleanup failed): the same retry.
  const uploadNeedsRecovery = snapshot.importError?.code === "recovery_required" && (!current || ["complete", "failed"].includes(current.stage));

  const send = async () => {
    if (!file) return;
    const accepted = await controller.uploadBackup(file);
    if (accepted) {
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <section className="local-backup-restore" aria-labelledby={`${id}-title`}>
      <div className="local-backup-restore__row">
        <UploadSimple size={22} className="local-backup-restore__icon" aria-hidden="true" />
        <div className="local-backup-restore__text">
          <h3 id={`${id}-title`}>Restore from a file</h3>
          <p id={`${id}-hint`}>You see a preview before anything changes</p>
        </div>
        {choosing && (
          <>
            <input
              ref={inputRef}
              id={`${id}-file`}
              className="sr-only"
              type="file"
              accept=".zip,application/zip"
              tabIndex={-1}
              aria-hidden="true"
              disabled={locked}
              onChange={(event) => setFile(event.target.files?.[0] || null)}
            />
            <button type="button" className="secondary-button local-backup-restore__choose" disabled={locked} aria-describedby={`${id}-hint`} onClick={() => inputRef.current?.click()}>
              {file ? "Choose another…" : "Choose file…"}
            </button>
          </>
        )}
      </div>

      {choosing && file && (
        <div className="local-backup-chosen">
          <p className="local-backup-file-name">
            <FileZip size={16} aria-hidden="true" />
            <span>{file.name}</span>
            <span className="local-backup-aside">{formatBackupBytes(file.size)}</span>
          </p>
          <p className="local-backup-hint">
            A complete export <strong>replaces the whole archive</strong> on this computer. A photo-only file adds the missing photos and
            replaces the different ones, without touching pieces, outfits or tags.
          </p>
          <div className="local-backup-actions">
            <button type="button" className="primary-button" disabled={locked} onClick={() => void send()}>
              <UploadSimple size={14} aria-hidden="true" />
              Upload and preview
            </button>
          </div>
        </div>
      )}
      {uploading && (
        <div className="local-backup-flow">
          <Progress label="Uploading the backup" loaded={snapshot.uploadProgress?.loaded ?? null} total={snapshot.uploadProgress?.total ?? null} />
          <p className="local-backup-hint">Keep this page open until the upload finishes.</p>
        </div>
      )}
      {working && !uploading && (
        <div className="local-backup-flow">
          <Progress
            label={STAGE_LABELS[current.stage] || "Importing…"}
            loaded={current.transfer?.bytes ? current.transfer.doneBytes : null}
            total={current.transfer?.bytes || null}
          />
          {["uploading", "extracting", "verifying"].includes(current.stage) && (
            <div className="local-backup-actions"><button type="button" className="secondary-button" disabled={Boolean(snapshot.importBusy)} onClick={() => void controller.cancelImport()}>Cancel</button></div>
          )}
          {["swapping", "applying_settings"].includes(current.stage) && <p className="local-backup-hint">Don’t close Wardrobe: this takes a few moments.</p>}
        </div>
      )}
      {current?.stage === "ready" && current.preview && ((current.preview.backup.content ?? "all") === "all" ? <ImportPreview key={current.preview.actionToken} controller={controller} snapshot={snapshot} current={current} /> : <PhotoPreview controller={controller} snapshot={snapshot} current={current} />)}
      {current?.stage === "ready" && current.error && <ImportError error={current.error} />}
      {current && ["complete", "failed", "recovery_required"].includes(current.stage) && <ImportOutcome controller={controller} snapshot={snapshot} current={current} />}
      <div className="local-backup-outcome" aria-live="polite" role="status">
        <ImportError error={snapshot.importError} />
      </div>
      {uploadNeedsRecovery && <RecoverButton controller={controller} snapshot={snapshot} />}
    </section>
  );
}

export function LocalBackupSettings({ controller, snapshot }) {
  const status = snapshot.status;
  // The controller outlives the tab: messages already read do not come back.
  useEffect(() => () => controller.clearMessages(), [controller]);
  return (
    <div className="local-backup">
      {snapshot.statusError && <p className="local-backup-alert" role="status">{snapshot.statusError}</p>}
      {status?.managed ? (
        <section className="local-backup-managed" aria-label="Export and import">
          <header className="local-backup-intro"><h2>Export and import</h2></header>
          <p className="local-backup-success">
            In the desktop app you export and import from the control panel: the Wardrobe icon in the menu bar or the
            notification area › Settings… › Storage, with “Export…” and “Import backup file…”. From there you can also include
            the API keys, protected by a passphrase.
          </p>
        </section>
      ) : (
        <>
          <ExportCard controller={controller} snapshot={snapshot} />
          <LocalBackupRestoreCard controller={controller} snapshot={snapshot} />
        </>
      )}
    </div>
  );
}
