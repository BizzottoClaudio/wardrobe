import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, ArrowLeft, CaretDown, Check, CheckCircle, PencilSimple, Plus, SlidersHorizontal, SpinnerGap, Trash, UploadSimple, WarningCircle, X } from "@phosphor-icons/react";
import { api } from "./api.js";
import { loadImportConfig } from "./import-config.js";
import { useViewerKeyboard } from "./hooks/useViewerKeyboard.js";
import { usePopoverOrigin } from "./hooks/usePopoverOrigin.js";
import { BASE_GARMENT_CATEGORIES } from "./categories.js";
import { ImportConfirmDialog } from "./import-confirm-dialog.jsx";
import { whiteBalanceNote } from "./white-balance.js";
import { colorName, normalizeHex } from "../shared/colors.mjs";
import {
  approvalHint, approvalLabel, cardImage, cardPhase, draftProblem, focusAfterRemoval,
  groupJobsByPhoto, metadataFromDraft, outcomeMessage, photoKeyOf, planApproval, runBulkApproval,
} from "./import-review.js";
import "./import-flow.css";

const API = "/api/import/jobs";
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const CATEGORY_LABEL = Object.fromEntries(BASE_GARMENT_CATEGORIES.map(({ id, label }) => [id, label]));

const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error("Could not read that image."));
  reader.readAsDataURL(file);
});

function deriveStatus(job) {
  const crop = job.stages?.crop;
  const garment = job.stages?.garment;
  if (job.error || crop?.status === "failed" || garment?.status === "failed") return { tone: "error", text: "Import needs attention", detail: crop?.error || garment?.error || job.error };
  if (garment?.status === "review") return { tone: "ready", text: "Ready for review" };
  if (crop?.status === "review") return { tone: "ready", text: "Crop ready for review" };
  if (crop?.status === "approved") return { tone: "processing", text: "Creating garment image" };
  return { tone: "processing", text: "Extracting clothing from image" };
}

function reviewStageFor(job) {
  if (job.stages?.garment?.status === "review") return "garment";
  if (job.stages?.crop?.status === "review") return "crop";
  return null;
}

function hasCleanupFailure(job) {
  return job.stages?.garment?.status === "failed" && Boolean(job.stages?.garment?.failedAssetUrl);
}

function defaultDraft(job) {
  const metadata = job.metadata || {};
  return {
    name: metadata.name || "New piece",
    part: metadata.part || "upperbody",
    color: normalizeHex(metadata.color) || "#d8d0c2",
    secondaryColor: metadata.secondaryColor || "",
    tags: Array.isArray(metadata.tags) ? metadata.tags.join(", ") : (metadata.tags || ""),
  };
}

const withoutKey = (record, key) => Object.fromEntries(Object.entries(record).filter(([id]) => id !== key));
const shownColorName = (draft) => colorName([draft.color, draft.secondaryColor], { capitalize: true }) || "Pick a color";
const swatchBackground = (draft) => {
  const primary = normalizeHex(draft.color) || "#d8d0c2";
  const secondary = normalizeHex(draft.secondaryColor);
  return secondary ? `linear-gradient(135deg, ${primary} 0 50%, ${secondary} 50% 100%)` : primary;
};

// The sheet the correction was measured on, drawn over the uploaded photo: the
// one thing that tells a good correction from one taken off the wrong surface.
function WhiteBalanceReview({ job }) {
  const { whiteBalance } = job;
  const note = whiteBalanceNote(whiteBalance);
  if (!note) return null;
  return (
    <div className="import-white-balance" data-tone={note.tone}>
      {whiteBalance.sheet && (
        <div className="import-white-balance__photo">
          <img src={job.originalAssetUrl} alt="Uploaded photo with the detected white sheet outlined" />
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><polygon points={whiteBalance.sheet.map((corner) => corner.join(",")).join(" ")} /></svg>
        </div>
      )}
      <p className="import-card__detail">
        <strong>{note.text}.</strong>{" "}
        {note.tone === "applied"
          ? "The outline shows the sheet we used. If it isn’t your sheet, or the colors look off, reject this item and import the photo again with white balance turned off."
          : "The item keeps the colors of the photo. For a correction, import it again with the sheet flat, fully in frame and in the same light as the clothes."}
      </p>
    </div>
  );
}

// The whole editor of one piece, opened from its card: every field, the white
// balance note, the regeneration direction. The cards only carry name, category
// and color.
function ReviewEditor({ job, stage, draft, setDraft, regenPrompt, setRegenPrompt, busy, onAction }) {
  const asset = job.stages[stage]?.assetUrl;
  const isCrop = stage === "crop";
  const primaryValid = HEX_COLOR.test(draft.color);
  const secondaryValid = !draft.secondaryColor || HEX_COLOR.test(draft.secondaryColor);
  return (
    <div className="import-editor">
      <img className="import-editor__preview" src={asset} alt={isCrop ? "Detected item crop" : "Extracted garment"} />
      <div className="import-fields">
        <p className="import-editor__stage">{isCrop ? "Found in the photo" : "Garment image"}</p>
        {isCrop && <p className="import-card__detail">Check that this crop holds the whole piece. Cutting it out creates the clean garment image, which you approve next.</p>}
        <div className="import-field"><label htmlFor={`name-${job.id}`}>Name</label><input id={`name-${job.id}`} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></div>
        <div className="import-field"><label htmlFor={`part-${job.id}`}>Category</label><select className="select-menu" id={`part-${job.id}`} value={draft.part} onChange={(event) => setDraft({ ...draft, part: event.target.value })}>{BASE_GARMENT_CATEGORIES.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}</select></div>
        <div className="import-field"><label htmlFor={`primary-${job.id}`}>Primary color <span className="import-color-name">{primaryValid ? colorName(draft.color, { capitalize: true }) : ""}</span></label><div className="import-color-row"><input id={`primary-${job.id}`} type="color" value={primaryValid ? draft.color : "#000000"} onChange={(event) => setDraft({ ...draft, color: event.target.value })} /><input aria-label="Primary color hex" aria-invalid={!primaryValid} value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })} /></div>{!primaryValid && <small className="import-field-error">Use a six-digit hex color, such as #d8d0c2.</small>}</div>
        <div className="import-field"><label htmlFor={`secondary-${job.id}`}>Secondary color <span>{draft.secondaryColor && secondaryValid ? colorName(draft.secondaryColor, { capitalize: true }) : "optional"}</span></label><input id={`secondary-${job.id}`} type="text" aria-invalid={!secondaryValid} placeholder="#hex or leave blank" value={draft.secondaryColor} onChange={(event) => setDraft({ ...draft, secondaryColor: event.target.value })} />{!secondaryValid && <small className="import-field-error">Use a six-digit hex color or leave this empty.</small>}</div>
        <div className="import-field"><label htmlFor={`tags-${job.id}`}>Details</label><input id={`tags-${job.id}`} value={draft.tags} placeholder="casual, cotton, striped" onChange={(event) => setDraft({ ...draft, tags: event.target.value })} /></div>
        {isCrop && <WhiteBalanceReview job={job} />}
        {!isCrop && <div className="import-field import-regenerate-field">
          <label htmlFor={`regenerate-${job.id}-${stage}`}>Regeneration direction <span>optional</span></label>
          <textarea id={`regenerate-${job.id}-${stage}`} rows="3" value={regenPrompt} onChange={(event) => setRegenPrompt(event.target.value)} placeholder="Example: preserve the original zipper and remove the retail tag" />
        </div>}
        <div className="import-actions">
          <button className="delete-button" type="button" disabled={busy} onClick={() => onAction("reject")}><Trash size={15} /> Reject</button>
          {!isCrop && <button className="secondary-button" type="button" disabled={busy} onClick={() => onAction("regenerate", regenPrompt)}><ArrowCounterClockwise size={15} /> Regenerate</button>}
          <button className="primary-button" type="button" disabled={busy || !draft.name.trim() || !primaryValid || !secondaryValid} onClick={() => onAction("approve")}>{busy ? <SpinnerGap size={15} className="import-spinner" /> : <Check size={15} weight="bold" />} {isCrop ? "Cut it out" : "Approve"}</button>
        </div>
      </div>
    </div>
  );
}

function CleanupEditor({ job, tolerance, setTolerance, busy, onPreview, onAccept }) {
  const stage = job.stages.garment;
  const contaminated = stage.cleanupDiagnostics?.contaminatedPixels;
  const previewTimer = useRef(null);
  useEffect(() => () => clearTimeout(previewTimer.current), []);
  const updateTolerance = (next) => {
    setTolerance(next);
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => onPreview(next), 300);
  };
  return (
    <div className="import-cleanup-editor">
      <p className="import-editor__stage">Background cleanup</p>
      <p className="import-card__detail">The generated garment is preserved below. Adjust the cleanup locally—this does not call the image model again.</p>
      <div className="import-cleanup-comparison">
        <figure><img src={stage.failedAssetUrl} alt="Generated garment on its chroma background" /><figcaption>Generated source</figcaption></figure>
        <figure><img src={stage.cleanupPreviewUrl || stage.failedAssetUrl} alt="Transparent garment cleanup preview" /><figcaption>{stage.cleanupPreviewUrl ? "Cleanup preview" : "Preview appears here"}</figcaption></figure>
      </div>
      <div className="import-field import-cleanup-strength">
        <label htmlFor={`cleanup-${job.id}`}>Cleanup strength <strong>{tolerance}</strong></label>
        <input id={`cleanup-${job.id}`} type="range" min="18" max="110" step="2" value={tolerance} onChange={(event) => updateTolerance(Number(event.target.value))} />
        <div className="import-cleanup-scale"><span>Preserve more edge detail</span><span>Remove more background</span></div>
      </div>
      {Number.isFinite(contaminated) && <p className="import-card__detail">The automated check sees {contaminated.toLocaleString()} tinted edge {contaminated === 1 ? "pixel" : "pixels"}. If the preview looks clean, you can still use it.</p>}
      <div className="import-actions">
        <button className="secondary-button" type="button" disabled={busy} onClick={() => onPreview(tolerance)}><ArrowCounterClockwise size={15} /> Preview cleanup</button>
        <button className="primary-button" type="button" disabled={busy} onClick={onAccept}><Check size={15} weight="bold" /> Use this cleanup</button>
      </div>
    </div>
  );
}

// One detected piece, side by side with the others of its photo: the picture,
// the tick that keeps it in the next approval, and name, category and color
// correctable where they stand. Everything else is behind Details.
function ReviewCard({ job, index, count, draft, setDraft, included, setIncluded, error, busy, locked, onDetails, onRemove, onRetry, onRetryCutout }) {
  const phase = cardPhase(job);
  const reviewable = phase === "garment" || phase === "crop";
  const problem = reviewable ? draftProblem(draft) : null;
  const name = draft.name.trim() || "Unnamed piece";
  const colorLabel = shownColorName(draft);
  const status = deriveStatus(job);
  const disabled = busy || locked;
  const onKeyDown = (event) => {
    if (event.key !== "Delete" || disabled) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName) && event.target.type !== "checkbox") return;
    event.preventDefault();
    onRemove();
  };
  return (
    <article
      className={`import-review-card is-${phase}${reviewable && !included ? " is-excluded" : ""}${error ? " is-error" : ""}`}
      data-job-id={job.id}
      role="group"
      aria-label={`Piece ${index + 1} of ${count}: ${name}`}
      aria-busy={busy || undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="import-review-card__art">
        <img src={cardImage(job)} alt="" />
        {reviewable && (
          <label className="import-review-card__select">
            <input type="checkbox" checked={included} disabled={disabled} aria-label={`Include ${name} in the approval`} onChange={(event) => setIncluded(event.target.checked)} />
            <span className="import-review-card__check" aria-hidden="true"><Check size={13} weight="bold" /></span>
          </label>
        )}
        {busy ? <span className="import-review-card__caption"><SpinnerGap size={14} className="import-spinner" /> Saving…</span>
          : phase === "working" ? <span className="import-review-card__caption"><SpinnerGap size={14} className="import-spinner" /> Cutting it out…</span>
          : phase === "crop" ? <span className="import-review-card__caption import-review-card__caption--quiet">Not cut out yet</span>
          : null}
      </div>
      <div className="import-review-card__name">
        <input aria-label="Name" title={draft.name} value={draft.name} disabled={disabled} aria-invalid={reviewable && !draft.name.trim()} placeholder="Name this piece" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        <PencilSimple size={14} aria-hidden="true" />
      </div>
      <div className="import-review-card__chips">
        <label className="import-review-card__chip">
          <span className="import-review-card__chip-text">{CATEGORY_LABEL[draft.part] || "Category"}</span>
          <CaretDown size={11} weight="bold" aria-hidden="true" />
          <select aria-label="Category" value={draft.part} disabled={disabled} onChange={(event) => setDraft({ ...draft, part: event.target.value })}>
            {BASE_GARMENT_CATEGORIES.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <label className="import-review-card__chip import-review-card__chip--color">
          <span className="import-review-card__swatch" style={{ background: swatchBackground(draft) }} aria-hidden="true" />
          <span className="import-review-card__chip-text">{colorLabel}</span>
          <input type="color" aria-label={`Color: ${colorLabel}. Change`} disabled={disabled} value={HEX_COLOR.test(draft.color) ? draft.color : "#000000"} onChange={(event) => setDraft({ ...draft, color: event.target.value })} />
        </label>
      </div>
      {error ? (
        <p className="import-review-card__note" data-tone="error"><WarningCircle size={14} aria-hidden="true" /> <span>{error}</span></p>
      ) : phase === "failed" ? (
        <p className="import-review-card__note" data-tone="error"><WarningCircle size={14} aria-hidden="true" /> <span>{status.detail || "The cutout failed."}</span></p>
      ) : phase === "cleanup" ? (
        <p className="import-review-card__note">The background needs a touch-up.</p>
      ) : problem && included ? (
        <p className="import-review-card__note" data-tone="error"><span>{problem}</span></p>
      ) : null}
      <div className="import-review-card__foot">
        {error && reviewable ? <button className="import-review-card__action import-review-card__action--retry" type="button" disabled={disabled} onClick={onRetry}><ArrowCounterClockwise size={14} /> Retry</button>
          : phase === "failed" && job.stages?.garment?.status === "failed" ? <button className="import-review-card__action import-review-card__action--retry" type="button" disabled={disabled} onClick={onRetryCutout}><ArrowCounterClockwise size={14} /> Retry</button>
          : phase === "working" ? <span className="import-review-card__wait">About a minute</span>
          : null}
        {(reviewable || phase === "cleanup") && <button className="import-review-card__action" type="button" disabled={disabled} onClick={onDetails} data-details-for={job.id}><SlidersHorizontal size={14} aria-hidden="true" /> {phase === "cleanup" ? "Fix background" : "Details"}</button>}
        <button className="icon-button import-icon-button import-review-card__remove" type="button" disabled={disabled} onClick={onRemove} aria-label={`Remove ${name}`} title="Remove (Delete)"><Trash size={15} /></button>
      </div>
    </article>
  );
}

/**
 * The import: its chip (Add clothes, then the import's progress), the window-wide
 * drop and paste, and the review popover. Mounted on every page, so a photo
 * dragged onto the window imports from anywhere (N1).
 *
 * `quiet`: the chip shows only while an import has something to say (a photo
 * being read, pieces to review, a notice), and then as a secondary: on desktop
 * Add clothes is Wardrobe's primary only. `activateRef.current()` does what a
 * click on the chip does, for a page's declared primary (Wardrobe's Add clothes).
 */
export function WardrobeImportFlow({ onGarmentApproved, externalSetup, idleLabel, onIdleActivate, quiet = false, activateRef }) {
  const inputRef = useRef(null);
  const closeButtonRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const identityRef = useRef(null);
  const approveRef = useRef(null);
  const doneRef = useRef(null);
  const gridRef = useRef(null);
  // Double-press guards: state arrives a render late, a second click would not see it.
  const bulkRunning = useRef(false);
  const inFlight = useRef(new Set());
  const pendingFocus = useRef(null);
  const [jobs, setJobs] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [regenerationPrompts, setRegenerationPrompts] = useState({});
  const [cleanupTolerances, setCleanupTolerances] = useState({});
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [activeKey, setActiveKey] = useState(null);
  const [excluded, setExcluded] = useState(() => new Set());
  const [cardErrors, setCardErrors] = useState({});
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [bulk, setBulk] = useState(null);
  const [outcome, setOutcome] = useState(null);
  // Something left the review since the panel opened: an empty queue then says
  // so ("All caught up") instead of offering a first import.
  const [reviewed, setReviewed] = useState(false);
  const [doneMessage, setDoneMessage] = useState(null);
  const [sourceNames, setSourceNames] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [setup, setSetup] = useState(null);
  const [analyzingFiles, setAnalyzingFiles] = useState([]);
  const [confirming, setConfirming] = useState({ open: false, files: [] });

  const setBusy = (id, on) => {
    if (on) inFlight.current.add(id); else inFlight.current.delete(id);
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  };

  const closePopover = () => {
    setOpen(false);
    setDetailId(null);
    setDoneMessage(null);
    setReviewed(false);
    setOutcome(null);
  };
  const closeDetails = () => {
    if (detailId) pendingFocus.current = { details: detailId };
    setDetailId(null);
  };

  // Same reasoning as Mirror: this popover is always mounted and toggles its
  // own backdrop, so Escape/body-scroll-lock must be gated on `open` rather
  // than bound for the component's whole lifetime.
  // The confirm dialog can sit on top of it ("Add another") and brings its own
  // Escape and focus, so the popover lets go of both meanwhile.
  // Escape in a piece's details goes back to all the pieces first.
  useViewerKeyboard(() => (detailId ? closeDetails() : closePopover()), closeButtonRef, open && !confirming.open);

  // Same trigger-anchored open as Mirror — the two chips sit side by side in
  // the top bar and shouldn't fly in from opposite corners of the viewport.
  const anchorToTrigger = usePopoverOrigin(triggerRef, panelRef, identityRef);
  const openPopover = () => { anchorToTrigger(); setOpen(true); };

  // The setup wizard can complete (e.g. a reference photo drop) without a page reload — resync
  // whenever the parent's copy of the setup status changes instead of only checking on mount.
  useEffect(() => {
    if (externalSetup) setSetup(externalSetup);
  }, [externalSetup]);

  useEffect(() => {
    loadImportConfig().then(setSetup).catch((requestError) => setSetup({ ready: false, error: requestError.message }));
    api(API)
      .then((storedJobs) => {
        const visibleJobs = storedJobs.filter((job) => job.status !== "complete" && job.stages?.crop?.status !== "rejected" && job.stages?.garment?.status !== "rejected");
        setJobs(visibleJobs);
        setDrafts(Object.fromEntries(visibleJobs.map((job) => [job.id, defaultDraft(job)])));
      })
      .catch(() => {});
  }, []);

  const refresh = useCallback(async (id) => {
    try {
      const next = await api(`${API}/${id}`);
      setJobs((current) => current.map((job) => job.id === id ? next : job));
      setDrafts((current) => current[id] ? current : { ...current, [id]: defaultDraft(next) });
    } catch (requestError) { setError(requestError.message); }
  }, []);

  useEffect(() => {
    if (!jobs.some((job) => job.stages?.crop?.status === "approved" && ["processing", "pending", "queued"].includes(job.stages?.garment?.status))) return undefined;
    const timer = setInterval(() => jobs.forEach((job) => {
      if (job.stages?.crop?.status === "approved" && ["processing", "pending", "queued"].includes(job.stages?.garment?.status)) refresh(job.id);
    }), 900);
    return () => clearInterval(timer);
  }, [jobs, refresh]);

  // Every way in (picker, drop, paste) stops at the confirm dialog first.
  const chooseFiles = useCallback((files) => {
    if (!setup?.ready) { openPopover(); return; }
    const images = [...files].filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;
    setConfirming((current) => ({ open: true, files: current.open ? [...current.files, ...images] : images }));
  }, [setup]);

  const submitFiles = useCallback(async (images, { whiteBalance }) => {
    setError(""); setNotice(null); setDoneMessage(null); setReviewed(false);
    for (const file of images) {
      setAnalyzingFiles((current) => [...current, file]);
      try {
        const imageDataUrl = await fileToDataUrl(file);
        const result = await api(API, { method: "POST", body: JSON.stringify({ imageDataUrl, filename: file.name, whiteBalance, metadata: { name: file.name.replace(/\.[^.]+$/, "") } }) });
        const createdJobs = result.jobs || [result];
        if (!createdJobs.length && result.noClothingDetected) {
          setNotice({ tone: "complete", text: "No clothing detected", detail: `We couldn’t find a distinct wearable item in ${file.name}. Try a clearer or more tightly framed image.` });
          openPopover();
          continue;
        }
        // The file name is only known here: the server keeps it to itself. A review
        // reopened after a reload names its photos by their order instead.
        setSourceNames((current) => ({ ...current, ...Object.fromEntries(createdJobs.map((job) => [photoKeyOf(job), file.name])) }));
        setJobs((current) => [...current, ...createdJobs]);
        setDrafts((current) => ({ ...current, ...Object.fromEntries(createdJobs.map((job) => [job.id, defaultDraft(job)])) }));
      } catch (requestError) { setError(requestError.message); }
      finally { setAnalyzingFiles((current) => current.filter((pending) => pending !== file)); }
    }
  }, []);

  useEffect(() => {
    let depth = 0;
    const onDragEnter = (event) => { if (![...event.dataTransfer.types].includes("Files")) return; event.preventDefault(); depth += 1; setDragging(true); };
    const onDragOver = (event) => { if ([...event.dataTransfer.types].includes("Files")) event.preventDefault(); };
    const onDragLeave = (event) => { event.preventDefault(); depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const onDrop = (event) => { event.preventDefault(); depth = 0; setDragging(false); chooseFiles(event.dataTransfer.files); };
    const onPaste = (event) => { const files = [...event.clipboardData.files]; if (files.some((file) => file.type.startsWith("image/"))) { event.preventDefault(); chooseFiles(files); } };
    window.addEventListener("dragenter", onDragEnter); window.addEventListener("dragover", onDragOver); window.addEventListener("dragleave", onDragLeave); window.addEventListener("drop", onDrop); window.addEventListener("paste", onPaste);
    return () => { window.removeEventListener("dragenter", onDragEnter); window.removeEventListener("dragover", onDragOver); window.removeEventListener("dragleave", onDragLeave); window.removeEventListener("drop", onDrop); window.removeEventListener("paste", onPaste); };
  }, [chooseFiles]);

  // A job that leaves the review for good (approved, rejected, removed).
  const dropJob = (id) => {
    setJobs((current) => current.filter((job) => job.id !== id));
    setReviewed(true);
    setDrafts((current) => withoutKey(current, id));
    setCardErrors((current) => withoutKey(current, id));
    setExcluded((current) => { if (!current.has(id)) return current; const next = new Set(current); next.delete(id); return next; });
    setDetailId((current) => (current === id ? null : current));
  };

  // The calls one approval always made, for one piece: its details, then its stage.
  // A found piece starts its cutout; a cutout enters the wardrobe. Throws on failure,
  // and the caller decides where the error shows.
  const approveJob = async (job, draft) => {
    const metadata = metadataFromDraft(draft);
    await api(`${API}/${job.id}/metadata`, { method: "PATCH", body: JSON.stringify({ metadata }) });
    if (cardPhase(job) === "crop") {
      const updated = await api(`${API}/${job.id}/stages/crop/approve`, { method: "POST" });
      setJobs((current) => current.map((item) => item.id === job.id ? updated : item));
      return { cutOut: true };
    }
    await api(`${API}/${job.id}/stages/garment/approve`, { method: "POST" });
    const garmentPath = `/api/import/library/import-${job.id}-garment.png`;
    onGarmentApproved?.({ id: `import-${job.id}`, ...metadata, image: garmentPath, thumbnail: garmentPath, modeledImage: null, modeledStatus: null, modeledError: null, modeledTier: null, palette: [metadata.color, metadata.secondaryColor].filter(Boolean), importJobId: job.id });
    dropJob(job.id);
    return { cutOut: false };
  };

  // One piece on its own: from its Details, or Retry on its card.
  const approveSingle = async (job) => {
    if (bulkRunning.current || inFlight.current.has(job.id)) return;
    setBusy(job.id, true);
    setCardErrors((current) => withoutKey(current, job.id));
    try {
      const draft = drafts[job.id] || defaultDraft(job);
      const { cutOut } = await approveJob(job, draft);
      const text = cutOut ? `${draft.name.trim()} is being cut out.` : `${draft.name.trim()} is in your wardrobe.`;
      if (!cutOut) setDoneMessage(text);
      setOutcome({ tone: "complete", text });
      setDetailId(null);
      pendingFocus.current = { after: job.id };
    } catch (requestError) {
      setCardErrors((current) => ({ ...current, [job.id]: requestError.message }));
      refresh(job.id);
    } finally { setBusy(job.id, false); }
  };

  const approveGroup = async (group) => {
    if (bulkRunning.current) return;
    const plan = planApproval(group.jobs, { excluded, drafts });
    const chosen = new Set([...plan.approve, ...plan.cutOut]);
    const order = group.jobs.filter((job) => chosen.has(job.id));
    if (!order.length) return;
    bulkRunning.current = true;
    setOutcome(null);
    setCardErrors((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !chosen.has(id))));
    const snapshot = new Map(order.map((job) => [job.id, { job, draft: drafts[job.id] || defaultDraft(job) }]));
    let previous = null;
    const result = await runBulkApproval(order.map((job) => job.id), (id) => approveJob(snapshot.get(id).job, snapshot.get(id).draft), {
      onProgress: ({ done, total, id }) => {
        setBulk({ done, total });
        if (previous) setBusy(previous, false);
        if (id) setBusy(id, true);
        previous = id;
      },
    });
    if (result.failed.length) {
      setCardErrors((current) => ({ ...current, ...Object.fromEntries(result.failed.map(({ id, error: message }) => [id, message])) }));
      result.failed.forEach(({ id }) => refresh(id));
      pendingFocus.current = { card: result.failed[0].id };
    } else {
      pendingFocus.current = { approve: true };
    }
    const message = outcomeMessage(result, plan.cutOut);
    setOutcome(message);
    if (message.tone === "complete") setDoneMessage(message.text);
    setBulk(null);
    bulkRunning.current = false;
  };

  const perform = async (job, stage, action, prompt = "") => {
    if (inFlight.current.has(job.id)) return;
    setBusy(job.id, true); setError("");
    try {
      const updated = await api(`${API}/${job.id}/stages/${stage}/${action}`, { method: "POST", body: action === "regenerate" ? JSON.stringify({ prompt }) : undefined });
      if (action === "reject") {
        pendingFocus.current = { after: job.id };
        setDoneMessage(null);
        dropJob(job.id);
      } else {
        setJobs((current) => current.map((item) => item.id === job.id ? updated : item));
        setCardErrors((current) => withoutKey(current, job.id));
      }
      if (action === "regenerate") {
        setRegenerationPrompts((current) => ({ ...current, [`${job.id}:${stage}`]: "" }));
        if (detailId === job.id) closeDetails();
      }
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(job.id, false); }
  };

  const performCleanup = async (job, action, requestedTolerance) => {
    setBusy(job.id, true); setError("");
    try {
      const tolerance = requestedTolerance ?? cleanupTolerances[job.id] ?? job.stages?.garment?.cleanupTolerance ?? 46;
      const updated = await api(`${API}/${job.id}/stages/garment/cleanup-${action}`, { method: "POST", body: JSON.stringify({ tolerance }) });
      setJobs((current) => current.map((item) => item.id === job.id ? updated : item));
      setCleanupTolerances((current) => ({ ...current, [job.id]: updated.stages?.garment?.cleanupTolerance ?? tolerance }));
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(job.id, false); }
  };

  const removeJob = async (job, groupIds) => {
    if (bulkRunning.current || inFlight.current.has(job.id)) return;
    setBusy(job.id, true); setError("");
    try {
      await api(`${API}/${job.id}`, { method: "DELETE" });
      const next = focusAfterRemoval(groupIds, job.id);
      pendingFocus.current = next ? { card: next } : { approve: true };
      setOutcome(null);
      setDoneMessage(null);
      dropJob(job.id);
    } catch (requestError) { setCardErrors((current) => ({ ...current, [job.id]: requestError.message })); }
    finally { setBusy(job.id, false); }
  };

  const groups = groupJobsByPhoto(jobs);
  const group = groups.find((entry) => entry.key === activeKey) || groups[0] || null;
  const detailJob = jobs.find((job) => job.id === detailId && (reviewStageFor(job) || hasCleanupFailure(job))) || null;
  const plan = group ? planApproval(group.jobs, { excluded, drafts }) : null;

  // Focus follows what just happened: the card that took a removed one's place, the
  // first card whose approval failed, the Details button a closed editor came from,
  // the Approve button, or the end of the review. After the DOM has the change.
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target || !open) return;
    pendingFocus.current = null;
    const panel = panelRef.current;
    const find = (selector) => panel?.querySelector(selector);
    let element = null;
    if (target.card) element = find(`[data-job-id="${target.card}"]`);
    else if (target.details) element = find(`[data-details-for="${target.details}"]`);
    else if (target.after) element = find(".import-review-card");
    element ||= approveRef.current && !approveRef.current.disabled ? approveRef.current : null;
    element ||= doneRef.current || find(".import-review-card") || closeButtonRef.current;
    element?.focus({ preventScroll: false });
  });

  const active = jobs[jobs.length - 1];
  const setupRequired = setup?.ready === false;
  const analyzing = analyzingFiles.length > 0;
  const analyzingStatus = { tone: "processing", text: analyzingFiles.length > 1 ? `Analyzing ${analyzingFiles.length} photos` : "Analyzing photo" };
  const readyCount = jobs.filter((job) => deriveStatus(job).tone === "ready").length;
  const activeStatus = setupRequired ? { tone: "error", text: "Setup required" } : analyzing ? analyzingStatus : active ? deriveStatus(active) : notice;
  const hasImportActivity = Boolean(jobs.length || notice || setupRequired || analyzing);

  // Chip identity, computed once. The header renders the same icon and the same
  // words so they can travel into it — see usePopoverOrigin and .popover-identity.
  const chipIcon = activeStatus?.tone === "processing" ? <SpinnerGap size={16} className="top-action__spinner" />
    : activeStatus?.tone === "error" ? <WarningCircle size={16} />
    : readyCount ? <span className="top-action__count">{readyCount}</span>
    : notice ? <X size={16} />
    : <Plus size={16} />;
  const chipLabel = activeStatus?.text || idleLabel || "Add clothes";
  const activate = () => {
    if (setupRequired || hasImportActivity) { openPopover(); return; }
    // Idle: this button doubles as whichever view's "add" action is relevant
    // right now (see App.jsx) — falls back to its own file picker otherwise.
    if (onIdleActivate) onIdleActivate();
    else inputRef.current?.click();
  };
  if (activateRef) activateRef.current = activate;

  const reviewing = Boolean(group);
  const sourceName = group ? sourceNames[group.key] : null;
  const title = detailJob ? (drafts[detailJob.id]?.name.trim() || "Piece details")
    : group ? `${group.jobs.length} ${group.jobs.length === 1 ? "piece" : "pieces"} found`
    : reviewed && !analyzing ? "All caught up"
    : setupRequired ? "Setup required"
    : analyzing ? analyzingStatus.text
    : notice?.text || chipLabel;
  const source = detailJob || !group ? null
    : sourceName ? `in ${sourceName}`
    : null;
  const locked = Boolean(bulk);

  const photoStrip = reviewing && (groups.length > 1 || analyzing) && !detailJob ? (
    <div className="import-photos" role="tablist" aria-label="Photos to review">
      {groups.map((entry, index) => {
        const selected = entry === group;
        const working = entry.jobs.filter((job) => cardPhase(job) === "working").length;
        const care = entry.jobs.filter((job) => ["failed", "cleanup"].includes(cardPhase(job))).length;
        const label = sourceNames[entry.key] || `Photo ${index + 1}`;
        return (
          <button
            key={entry.key}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`import-photos__tab${selected ? " is-active" : ""}`}
            disabled={locked && !selected}
            onClick={() => { setActiveKey(entry.key); setOutcome(null); }}
          >
            {entry.originalAssetUrl ? <img src={entry.originalAssetUrl} alt="" /> : <span className="import-photos__blank" aria-hidden="true" />}
            <span className="import-photos__text"><span className="import-photos__name">{label}</span><span className="import-photos__count">{entry.jobs.length} {entry.jobs.length === 1 ? "piece" : "pieces"}{working ? ` · ${working} working` : ""}{care ? ` · ${care} to check` : ""}</span></span>
          </button>
        );
      })}
      {analyzing && <span className="import-photos__tab is-pending" aria-live="polite"><SpinnerGap size={16} className="import-spinner" aria-hidden="true" /><span className="import-photos__text"><span className="import-photos__name">Reading {analyzingFiles.length > 1 ? `${analyzingFiles.length} photos` : "a photo"}…</span><span className="import-photos__count">A few seconds</span></span></span>}
    </div>
  ) : null;

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" multiple hidden disabled={!setup?.ready} onChange={(event) => { chooseFiles(event.target.files); event.target.value = ""; }} />
      <ImportConfirmDialog
        open={confirming.open}
        files={confirming.files}
        onRemove={(removed) => setConfirming((current) => ({ ...current, files: current.files.filter((file) => file !== removed) }))}
        onCancel={() => setConfirming((current) => ({ ...current, open: false }))}
        onConfirm={(options) => { setConfirming((current) => ({ ...current, open: false })); submitFiles(confirming.files, options); }}
        // Kept until the closing animation ends, or the dialog would empty while fading out.
        onClosed={() => setConfirming((current) => (current.open ? current : { open: false, files: [] }))}
      />
      <div className="import-drop-overlay" data-active={dragging && !setupRequired} aria-hidden={!dragging || setupRequired}><div className="import-drop-target is-over"><UploadSimple size={34} weight="light" /><h2>Drop clothing images</h2><p>A single garment or a photo of a full outfit works. Your wardrobe stays exactly where you left it.</p></div></div>
      {(!quiet || jobs.length > 0 || analyzing || Boolean(notice)) && <button
        type="button"
        ref={triggerRef}
        className={`top-action ${quiet ? "top-action--secondary" : "top-action--primary"}${activeStatus?.tone === "error" ? " is-error" : ""}${open ? " is-morphing" : ""}`}
        onClick={activate}
        aria-label={setupRequired ? "Open setup instructions" : hasImportActivity ? "Open import progress" : (idleLabel || "Add clothes")}
      >
        {chipIcon}
        <span className="top-action__label">{chipLabel}</span>
      </button>}
      <div className="import-popover-backdrop" data-open={open} onMouseDown={(event) => event.target === event.currentTarget && closePopover()}>
        <section ref={panelRef} className={`import-popover${reviewing && !detailJob ? " is-reviewing" : ""}${detailJob ? " is-detail" : ""}${!jobs.length && reviewed && !analyzing ? " is-done" : ""}`} style={group ? { "--import-columns": Math.min(Math.max(group.jobs.length, 2), 3) } : undefined} role="dialog" aria-modal="true" aria-labelledby="import-title">
          <header className="import-popover__header">
            <div className="import-popover__heading">
              {detailJob ? <button className="import-popover__back" type="button" onClick={closeDetails}><ArrowLeft size={14} aria-hidden="true" /> All pieces</button> : <p className="import-popover__eyebrow popover-eyebrow">Wardrobe import</p>}
              <div className="popover-identity" ref={identityRef}>
                <span className="popover-identity__icon" aria-hidden="true">{chipIcon}</span>
                <h2 className="import-popover__title" id="import-title">{title}</h2>
                {source && <span className="import-popover__source">{source}</span>}
              </div>
            </div>
            <button className="icon-button import-icon-button" type="button" onClick={closePopover} aria-label="Close import progress" ref={closeButtonRef}><X size={20} /></button>
          </header>
          {!jobs.length ? (
            setupRequired ? <div className="import-drop-target import-setup-warning"><WarningCircle size={30} /><h2>Setup required</h2><p>Add your OpenAI API key to <code>.env</code> and a PNG reference photo of yourself at <code>{setup.modelReference || "data/model-reference.png"}</code>, then restart the app.</p></div>
            : analyzing ? <div className="import-drop-target import-loading-target"><SpinnerGap size={30} className="import-spinner" /><h2>Reading your photo</h2><p>We’re identifying each clothing item and framing it for review. This takes a few seconds.</p></div>
            : reviewed ? (
              <div className="import-drop-target import-done" role="status">
                <CheckCircle size={30} weight="light" aria-hidden="true" />
                <p>{doneMessage || "Nothing left to review."}</p>
                <div className="import-done__actions">
                  <button className="secondary-button" type="button" disabled={!setup?.ready} onClick={() => inputRef.current?.click()}><Plus size={15} /> Add another photo</button>
                  <button className="primary-button" type="button" ref={doneRef} onClick={closePopover}>Done</button>
                </div>
              </div>
            )
            : <div className="import-drop-target"><UploadSimple size={28} /><h2>{notice ? "Try another image" : "Choose or paste an image"}</h2><p>{notice?.detail || "We’ll isolate each clothing item, suggest its details, and hold everything for your approval."}</p><button className="primary-button" type="button" disabled={!setup?.ready} onClick={() => { setNotice(null); inputRef.current?.click(); }}>Choose images</button></div>
          ) : detailJob ? (
            <div className="import-details">
              {reviewStageFor(detailJob)
                ? <ReviewEditor job={detailJob} stage={reviewStageFor(detailJob)} draft={drafts[detailJob.id] || defaultDraft(detailJob)} setDraft={(draft) => setDrafts((current) => ({ ...current, [detailJob.id]: draft }))} regenPrompt={regenerationPrompts[`${detailJob.id}:${reviewStageFor(detailJob)}`] || ""} setRegenPrompt={(prompt) => setRegenerationPrompts((current) => ({ ...current, [`${detailJob.id}:${reviewStageFor(detailJob)}`]: prompt }))} busy={busyIds.has(detailJob.id) || locked} onAction={(action, prompt) => (action === "approve" ? approveSingle(detailJob) : perform(detailJob, reviewStageFor(detailJob), action, prompt))} />
                : <CleanupEditor job={detailJob} tolerance={cleanupTolerances[detailJob.id] ?? detailJob.stages.garment.cleanupTolerance ?? 46} setTolerance={(tolerance) => setCleanupTolerances((current) => ({ ...current, [detailJob.id]: tolerance }))} busy={busyIds.has(detailJob.id) || locked} onPreview={(tolerance) => performCleanup(detailJob, "preview", tolerance)} onAccept={() => performCleanup(detailJob, "accept")} />}
              {cardErrors[detailJob.id] && <p className="import-status is-error" role="alert">{cardErrors[detailJob.id]}</p>}
            </div>
          ) : (
            <>
              {photoStrip}
              <div className="import-review-grid" ref={gridRef} role={groups.length > 1 || analyzing ? "tabpanel" : undefined} aria-label={groups.length > 1 || analyzing ? title : undefined}>
                {group.jobs.map((job, index) => {
                  const groupIds = group.jobs.map((entry) => entry.id);
                  return (
                    <ReviewCard
                      key={job.id}
                      job={job}
                      index={index}
                      count={group.jobs.length}
                      draft={drafts[job.id] || defaultDraft(job)}
                      setDraft={(draft) => { setDrafts((current) => ({ ...current, [job.id]: draft })); setOutcome(null); }}
                      included={!excluded.has(job.id)}
                      setIncluded={(on) => setExcluded((current) => { const next = new Set(current); if (on) next.delete(job.id); else next.add(job.id); return next; })}
                      error={cardErrors[job.id]}
                      busy={busyIds.has(job.id)}
                      locked={locked}
                      onDetails={() => { setDetailId(job.id); setOutcome(null); }}
                      onRemove={() => removeJob(job, groupIds)}
                      onRetry={() => approveSingle(job)}
                      onRetryCutout={() => perform(job, "garment", "regenerate", "")}
                    />
                  );
                })}
              </div>
              <div className="import-review-bar">
                <button className="secondary-button" type="button" disabled={!setup?.ready} onClick={() => inputRef.current?.click()}><Plus size={15} /> Add another photo</button>
                <p className="import-review-bar__hint" role="status" data-tone={outcome?.tone}>
                  {bulk ? `Approving ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}…` : outcome?.text || approvalHint(plan)}
                </p>
                <button
                  ref={approveRef}
                  className="primary-button import-review-bar__approve"
                  type="button"
                  disabled={locked || !plan.total}
                  aria-busy={locked || undefined}
                  onClick={() => approveGroup(group)}
                >
                  {locked ? <SpinnerGap size={15} className="import-spinner" aria-hidden="true" /> : <Check size={15} weight="bold" aria-hidden="true" />}
                  {locked ? "Approving…" : approvalLabel(plan)}
                </button>
              </div>
            </>
          )}
          {error && <p className="import-status is-error" role="alert">{error}</p>}
        </section>
      </div>
    </>
  );
}
