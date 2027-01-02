import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowCounterClockwise, Lightbulb, Palette, PencilSimple, Plus, Sparkle, SpinnerGap, TShirt, X } from "@phosphor-icons/react";
import { CheckCircle } from "@phosphor-icons/react";
import { OptimizedImage } from "./OptimizedImage.jsx";
import { api } from "./api.js";
import { GARMENT_PART_MAP } from "../shared/garments.mjs";
import { OUTFIT_MAX_PIECES } from "../shared/outfit-rules.mjs";
import { migrateOutfit, resolveOutfitPieces } from "../shared/wardrobe-model.mjs";
import { GenerateButton, RefineComposer, StageChip, StageError, StageStatus, useRememberedTier } from "./components/ModelPhotoControls.jsx";
import { SuggestionPanel } from "./suggestions.jsx";
import { OutfitStack } from "./components/OutfitStack.jsx";
import { PiecePicker } from "./components/PiecePicker.jsx";
import { ViewerPanel } from "./components/ViewerPanel.jsx";
import { PanelActions } from "./components/PanelActions.jsx";
import { EditableTitle } from "./components/EditableTitle.jsx";
import { PageStatus } from "./components/PageStatus.jsx";
import { PageActions } from "./components/page-actions.jsx";
import { useViewerKeyboard } from "./hooks/useViewerKeyboard.js";
import { useWornToday } from "./hooks/useWornToday.js";
import { useOutfitWear } from "./hooks/useOutfitWear.js";
import { lastWornLabel } from "../shared/last-worn.mjs";
import { OUTFIT_STAGE_VIEWS, initialOutfitStage, modelStageKind, modelTabSignal, stageViewForKey } from "./outfit-stage.js";
import { updateBrowserSet, useBrowserState } from "./browser-state.js";
import "./outfits.css";
import "./suggestions.css";

// Fixed spots (per body part) where the outfit viewer scatters its composing
// pieces. Mirrors the flat-lay layout from the OutfitStack zones
// (see components/OutfitStack.jsx).
const HOVER_SLOTS = {
  upperbody: [
    { top: "6%", left: "8%", maxH: "50%", maxW: "42%", rot: -6 },
    { top: "6%", right: "8%", maxH: "50%", maxW: "42%", rot: 6 },
  ],
  wholebody_up: [
    { top: "6%", left: "8%", maxH: "50%", maxW: "42%", rot: -6 },
    { top: "6%", right: "8%", maxH: "50%", maxW: "42%", rot: 6 },
  ],
  lowerbody: [
    { bottom: "6%", right: "8%", maxH: "50%", maxW: "42%", rot: 6 },
    { bottom: "6%", left: "8%", maxH: "50%", maxW: "42%", rot: -6 },
  ],
  // Full-length pieces get the tall centre of the card, since they are the
  // whole outfit rather than one half of it.
  dress: [
    { top: "8%", left: "50%", maxH: "78%", maxW: "46%", rot: -3 },
    { top: "8%", right: "10%", maxH: "78%", maxW: "46%", rot: 4 },
  ],
  jumpsuit: [
    { top: "8%", left: "50%", maxH: "78%", maxW: "46%", rot: -3 },
    { top: "8%", right: "10%", maxH: "78%", maxW: "46%", rot: 4 },
  ],
  skirt: [
    { bottom: "6%", right: "8%", maxH: "46%", maxW: "42%", rot: 6 },
    { bottom: "6%", left: "8%", maxH: "46%", maxW: "42%", rot: -6 },
  ],
  shorts: [
    { bottom: "6%", right: "8%", maxH: "40%", maxW: "40%", rot: 6 },
    { bottom: "6%", left: "8%", maxH: "40%", maxW: "40%", rot: -6 },
  ],
  bodysuit: [
    { top: "6%", left: "8%", maxH: "50%", maxW: "42%", rot: -6 },
    { top: "6%", right: "8%", maxH: "50%", maxW: "42%", rot: 6 },
  ],
  shoes: [
    { bottom: "8%", left: "16%", maxH: "24%", maxW: "30%", rot: -4 },
    { bottom: "8%", right: "16%", maxH: "24%", maxW: "30%", rot: 4 },
  ],
  socks: [
    { bottom: "32%", left: "22%", maxH: "18%", maxW: "24%", rot: -3 },
    { bottom: "32%", right: "22%", maxH: "18%", maxW: "24%", rot: 3 },
  ],
  accessories_up: [
    { top: "8%", right: "12%", maxH: "26%", maxW: "28%", rot: 8 },
    { top: "8%", left: "12%", maxH: "26%", maxW: "28%", rot: -8 },
  ],
};

// Deterministic hash -> [0,1), used to jitter pieces that overflow their
// predefined slot so the same outfit always scatters the same way.
function hash01(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function hoverSlot(part, indexAmongPart, outfitId, itemId) {
  const slots = HOVER_SLOTS[part] || HOVER_SLOTS.upperbody;
  const base = slots[indexAmongPart % slots.length];
  if (indexAmongPart < slots.length) return base;

  const jitterX = (hash01(`${outfitId}:${itemId}:x`) - 0.5) * 16;
  const jitterY = (hash01(`${outfitId}:${itemId}:y`) - 0.5) * 10;
  const jitterR = (hash01(`${outfitId}:${itemId}:r`) - 0.5) * 12;

  const slot = { ...base };
  if (slot.top != null) slot.top = `${parseFloat(slot.top) + jitterY}%`;
  if (slot.bottom != null) slot.bottom = `${parseFloat(slot.bottom) - jitterY}%`;
  if (slot.left != null) slot.left = `${parseFloat(slot.left) + jitterX}%`;
  if (slot.right != null) slot.right = `${parseFloat(slot.right) - jitterX}%`;
  slot.rot = (slot.rot || 0) + jitterR;
  slot.maxH = `${parseFloat(slot.maxH) * 0.82}%`;
  slot.maxW = `${parseFloat(slot.maxW) * 0.82}%`;
  return slot;
}

// The outfit viewer's flat-lay (OutfitFlatLay below). The cards in the list
// gather their pieces instead (OutfitGathered).
function scatteredPieces(outfitId, pieces) {
  if (pieces.length === 1) {
    const item = pieces[0];
    const isFull = item.part === "dress" || item.part === "jumpsuit";
    const style = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      maxHeight: isFull ? "82%" : "68%",
      maxWidth: "68%",
    };
    return <OptimizedImage key={item.id} className="outfit-card-hover-piece outfit-card-solo-piece" src={item.image || item.thumbnail} alt="" style={style} />;
  }
  const seenByPart = {};
  return pieces.map((item) => {
    const part = item.part || "upperbody";
    const index = (seenByPart[part] = (seenByPart[part] || 0) + 1) - 1;
    const slot = hoverSlot(part, index, outfitId, item.id);
    const style = { "--rot": `${slot.rot}deg`, maxHeight: slot.maxH, maxWidth: slot.maxW };
    if (slot.top != null) style.top = slot.top;
    if (slot.bottom != null) style.bottom = slot.bottom;
    if (slot.left != null) style.left = slot.left;
    if (slot.right != null) style.right = slot.right;
    return <OptimizedImage key={item.id} className="outfit-card-hover-piece" src={item.image || item.thumbnail} alt="" style={style} />;
  });
}

// The outfit card lays its pieces out the way you would on the bed: gathered,
// not scattered. The anchor (a dress, a coat, else the top) stands tall on the
// left; the rest queue beside it in worn order, top of the body first. A card
// four to a row has no room for the viewer's scatter: there the pieces would
// float apart in empty space and shrink to nothing.
const ANCHOR_ORDER = ["dress", "jumpsuit", "wholebody_up", "upperbody", "bodysuit", "lowerbody", "skirt", "shorts", "shoes", "socks", "accessories_up"];
const WORN_ORDER = ["accessories_up", "wholebody_up", "upperbody", "bodysuit", "dress", "jumpsuit", "lowerbody", "skirt", "shorts", "socks", "shoes"];

function rankIn(order, part) {
  const index = order.indexOf(part);
  return index < 0 ? order.length : index;
}

function gatherPieces(pieces) {
  if (!pieces.length) return { anchor: null, rest: [] };
  // Array#sort is stable, so pieces of the same part keep the outfit's order.
  const anchor = [...pieces].sort((a, b) => rankIn(ANCHOR_ORDER, a.part) - rankIn(ANCHOR_ORDER, b.part))[0];
  const rest = pieces.filter((piece) => piece !== anchor).sort((a, b) => rankIn(WORN_ORDER, a.part) - rankIn(WORN_ORDER, b.part));
  return { anchor, rest };
}

function OutfitGathered({ pieces }) {
  const { anchor, rest } = gatherPieces(pieces);
  if (!anchor) return null;
  // One column beside the anchor up to three pieces, then two, then three:
  // OUTFIT_MAX_PIECES is 12, and a single column of eleven would be slivers.
  const columns = rest.length > 6 ? 3 : rest.length > 3 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(rest.length / columns));
  return (
    <div
      className="outfit-gathered"
      data-solo={rest.length ? undefined : ""}
      style={{ "--gather-cols": columns, "--gather-rows": rows }}
    >
      {[anchor, ...rest].map((item, index) => (
        <span key={`${item.id}:${item.variantId || ""}:${index}`} className={`outfit-gathered__piece${index ? "" : " is-anchor"}`} data-part={item.part || undefined}>
          <OptimizedImage src={item.thumbnail || item.image} alt="" sizes={index ? "90px" : "160px"} />
        </span>
      ))}
    </div>
  );
}

// The scattered flat-lay, drawn by the outfit viewer when there is no modeled
// photo to show.
function OutfitFlatLay({ outfitId, pieces }) {
  return <div className="outfit-card-flatlay">{scatteredPieces(outfitId, pieces)}</div>;
}

// What a lineup change wipes (scripts/outfits-api.mjs normalizeOutfit), naming
// only what this outfit has. Null when there's nothing to lose.
function clearedOnSave(outfit) {
  const parts = [
    outfit?.modeledImage && "the model photo",
    outfit?.description && "the style notes",
    outfit?.tags?.length && "the tags",
  ].filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

// Create and edit both go through the shared picker; the name and its error
// live here, in the picker's footer.
//
// Exported for the garment sheet's "Add to outfit" (App.jsx), which opens a new
// outfit with that garment already picked: `initialPieces` ([{ itemId,
// variantId }]) seeds a new outfit and is ignored when editing one. Saving is
// still the caller's, through `onSave({ name, pieces })`.
export function OutfitPicker({ items, outfit, initialPieces = null, onCancel, onSave }) {
  const [name, setName] = useState(outfit?.name || "");
  const [error, setError] = useState("");
  // Snapshot at mount. `items` holds active pieces only (App.jsx): retired or
  // deleted pieces can't be shown, so they are dropped on save, and the notice
  // says so. The lineup then changes, so the server also clears the modeled
  // photo, description and tags (scripts/outfits-api.mjs normalizeOutfit).
  const [{ initialSelection, missing }] = useState(() => {
    const all = outfit ? migrateOutfit(outfit, items).pieces : migrateOutfit({ pieces: initialPieces || [] }, items).pieces;
    const ids = new Set(items.map((item) => item.id));
    const initialSelection = all.filter((piece) => ids.has(piece.itemId));
    return { initialSelection, missing: all.length - initialSelection.length };
  });

  // Rejecting (not returning quietly) keeps the picker open and opens its
  // phone tray, where this error is shown.
  const save = async (pieces) => {
    setError("");
    const fail = (message) => { setError(message); throw new Error(message); };
    if (!name.trim()) fail("Give this outfit a name.");
    if (!pieces.length) fail("Pick at least one piece.");
    try {
      await onSave({ name: name.trim(), pieces });
    } catch (saveError) {
      fail(saveError.message || "Could not save this outfit.");
    }
  };

  return (
    <PiecePicker
      title={outfit ? "Edit outfit" : "New outfit"}
      items={items}
      initialSelection={initialSelection}
      rules="outfit"
      confirmLabel="Save outfit"
      minPieces={0}
      maxPieces={OUTFIT_MAX_PIECES}
      notice={missing > 0 && (
        <p className="piece-picker__notice">
          {missing === 1 ? "1 piece is" : `${missing} pieces are`} no longer in your wardrobe and will be removed when you save.
          {clearedOnSave(outfit) && ` Saving also clears ${clearedOnSave(outfit)}, made for the old lineup.`}
        </p>
      )}
      // O2 · B: filters in a column on the left, the chosen pieces in a tray at
      // the bottom with the name and Save beside them: you finish where you look.
      layout="composer"
      emptyHint="Pick pieces to build the look."
      footer={(
        <>
          <input
            className="piece-picker__tray-input"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            aria-label="Outfit name"
            aria-invalid={error === "Give this outfit a name." || undefined}
            placeholder="Name, e.g. Saturday errands"
          />
          {error && <p className="status error outfit-error" role="alert">{error}</p>}
        </>
      )}
      onConfirm={save}
      onClose={onCancel}
    />
  );
}

function OutfitCard({ outfit, itemMap, onOpen, wornToday, wearReady, onWear, lastWornAt, lastWornKnown }) {
  const pieces = resolveOutfitPieces(outfit, itemMap);
  const hasModeledImage = Boolean(outfit.modeledImage);
  const processing = outfit.modeledStatus === "processing";
  const wornId = `outfit-worn-${outfit.id}`;
  // Today's checkmark is instant and cross-browser; the log catches up on the
  // next load. Until the log has answered, say nothing rather than "Never worn".
  const wornLabel = wornToday ? "Worn today" : lastWornKnown ? lastWornLabel(lastWornAt) : "";

  // The card is one big button, so the wear control cannot live inside it —
  // nested buttons are invalid and the inner one would never receive a click.
  // It sits alongside as a real button, placed by CSS beside the name, under
  // the art: never over the photo, where on a phone it used to cover the face.
  return (
    <div className="outfit-card-wrap">
      <button
        type="button"
        className="outfit-card"
        onClick={(event) => onOpen(outfit.id, event.currentTarget)}
        aria-label={`View ${outfit.name}`}
        aria-describedby={wornLabel ? wornId : undefined}
      >
        <div className={`outfit-card-art${processing ? " is-processing" : ""}`}>
          {hasModeledImage ? (
            <>
              <div className="outfit-card-hero">
                <OptimizedImage src={outfit.modeledImage} alt="" sizes="(max-width: 640px) 46vw, 240px" />
              </div>
              {!!pieces.length && <div className="outfit-card-hover-pieces"><OutfitGathered pieces={pieces} /></div>}
            </>
          ) : pieces.length ? (
            <OutfitGathered pieces={pieces} />
          ) : (
            <OutfitStack items={pieces} />
          )}
          {processing && (
            <div className="outfit-card-processing">
              <p className="outfit-card-status"><SpinnerGap size={13} className="outfit-card-spinner" aria-hidden="true" /> Making the photo…</p>
            </div>
          )}
        </div>
        <span className="outfit-card-meta">
          <span className="outfit-card-name">{outfit.name}</span>
          <span className="outfit-card-worn" id={wornId}>{wornLabel || "\u00a0"}</span>
        </span>
      </button>
      <button
        type="button"
        className={`outfit-worn-btn${wornToday ? " is-worn" : ""}`}
        onClick={() => wearReady && !wornToday && onWear(outfit)}
        disabled={!wearReady || wornToday}
        aria-pressed={wornToday}
        aria-label={wornToday ? `${outfit.name}: logged as worn today` : `Wore ${outfit.name} today`}
        title={wornToday ? "Worn today" : "Wore it today"}
      >
        <CheckCircle size={18} weight={wornToday ? "fill" : "regular"} aria-hidden="true" />
      </button>
    </div>
  );
}

// The switch above the outfit's picture (C2 · B): Pieces / On model, the WAI-ARIA
// tabs pattern with automatic activation. It rides on the stage's bottom-left
// corner, in the band the stage keeps clear for it.
function OutfitStageSwitch({ view, onChange, signal, idBase, disabled }) {
  const tabRefs = useRef({});
  const onKeyDown = (event) => {
    const next = stageViewForKey(view, event.key);
    if (!next) return;
    event.preventDefault();
    onChange(next);
    tabRefs.current[next]?.focus({ preventScroll: true });
  };
  return (
    <div className="outfit-stage-switch" role="tablist" aria-label="Show the outfit as" onKeyDown={onKeyDown} inert={disabled || undefined}>
      {OUTFIT_STAGE_VIEWS.map((option) => {
        const selected = option.id === view;
        const icon = option.id === "pieces"
          ? <TShirt size={15} weight={selected ? "fill" : "regular"} aria-hidden="true" />
          : signal === "making"
            ? <SpinnerGap size={15} className="modeled-photo-spinner" aria-hidden="true" />
            : <Sparkle size={15} weight={selected ? "fill" : "regular"} aria-hidden="true" />;
        return (
          <button
            key={option.id}
            ref={(element) => { tabRefs.current[option.id] = element; }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${option.id}`}
            aria-controls={`${idBase}-panel`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={`outfit-stage-switch__tab${selected ? " is-active" : ""}`}
            onClick={() => onChange(option.id)}
          >
            {icon}
            {option.label}
            {option.id === "model" && signal === "making" && <span className="sr-only">, photo being made</span>}
            {option.id === "model" && signal === "failed" && (
              <>
                <span className="outfit-stage-switch__flag" aria-hidden="true" />
                <span className="sr-only">, last photo failed</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

function OutfitViewer({ outfit, itemMap, onClose, onEdit, onDelete, onGenerateModeled, onRename, premiumAllowed, provider, openedFrom, wornToday, wearReady, onWear, lastWornAt, lastWornKnown }) {
  const closeButtonRef = useRef(null);
  const idBase = `outfit-stage-${useId().replace(/:/g, "")}`;
  const pieces = resolveOutfitPieces(outfit, itemMap);
  // Retired or deleted pieces: itemMap holds active pieces only.
  const missing = migrateOutfit(outfit).pieces.filter((piece) => !itemMap[piece.itemId]).length;
  const [view, setView] = useState(() => initialOutfitStage(outfit));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [refining, setRefining] = useState(false);
  const [generateError, setGenerateError] = useState("");
  // The chip the refine composer grows out of and shrinks back into.
  const refineChipRef = useRef(null);
  const { tier, tiers, chooseTier, tierReady, tierStateError } = useRememberedTier(provider, premiumAllowed);
  const processing = outfit.modeledStatus === "processing";
  const modelKind = modelStageKind(outfit);
  const signal = modelTabSignal(outfit, generateError);
  const failed = !processing && (generateError || outfit.modeledStatus === "error");
  // The server refuses a photo of pieces that left the wardrobe.
  const photoHint = missing > 0 ? "Edit the outfit first" : undefined;
  const onModel = view === "model";
  const wornLabel = wornToday ? "Worn today" : lastWornKnown ? lastWornLabel(lastWornAt) : "";

  useViewerKeyboard(onClose, closeButtonRef);

  const changeView = (next) => {
    if (next !== "model") setRefining(false);
    setView(next);
  };

  const generate = async (chosenTier) => {
    setBusy(true);
    setGenerateError("");
    try {
      await onGenerateModeled(outfit, chosenTier, note.trim());
      setNote("");
      setRefining(false);
    } catch (error) {
      setGenerateError(error.message || "Could not start generating a model photo.");
    } finally {
      setBusy(false);
    }
  };

  // What the stage holds. Pieces is the garments and nothing else; On model is
  // the photo, or the place it will be, with every AI control there is.
  let art;
  let overlay = null;
  if (!onModel) {
    art = pieces.length ? <OutfitFlatLay outfitId={outfit.id} pieces={pieces} /> : <OutfitStack items={pieces} />;
  } else if (modelKind === "photo") {
    art = (
      <div className="outfit-model-photo">
        <OptimizedImage src={outfit.modeledImage} alt={`${outfit.name} worn by a model`} sizes="(max-width: 860px) 90vw, 460px" priority />
      </div>
    );
    // Another go at an existing photo is a glass chip that opens the note:
    // refining with a note is the point of regenerating an outfit. Top left,
    // clear of the switch below and the close button on the right.
    overlay = (
      <div className="stage-action outfit-model-action">
        {processing ? (
          <StageStatus>Generating model photo…</StageStatus>
        ) : (
          <StageChip
            ref={refineChipRef}
            icon={<ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />}
            label="Refine photo"
            onClick={() => setRefining(true)}
            disabled={missing > 0}
            title={photoHint}
            concealed={refining}
          />
        )}
      </div>
    );
  } else {
    art = null;
    // The empty view is the invitation: what it makes, how long, at what
    // quality. A light button, so "Wore it today" stays the one primary.
    overlay = (
      <div className="outfit-model-empty">
        {modelKind === "making" ? (
          <>
            <StageStatus>Generating model photo…</StageStatus>
            <p className="outfit-model-empty__note">About a minute. You can close this panel meanwhile.</p>
          </>
        ) : (
          <>
            <span className="outfit-model-empty__icon" aria-hidden="true"><Sparkle size={22} /></span>
            <p className="outfit-model-empty__title">{failed ? "No model photo yet" : "See it on your model"}</p>
            <p className="outfit-model-empty__note">
              {missing > 0
                ? "Some pieces left your wardrobe. Edit the outfit first."
                : "An AI photo of these pieces worn together. About a minute."}
            </p>
            <GenerateButton
              icon={<Sparkle size={16} weight="bold" aria-hidden="true" />}
              label={failed ? "Try again" : "Generate model photo"}
              busy={busy}
              disabled={!tierReady || missing > 0}
              title={photoHint}
              onGenerate={generate}
              tier={tier}
              tiers={tiers}
              onTierChange={chooseTier}
              premiumAllowed={premiumAllowed}
              tierStateError={tierStateError}
            />
          </>
        )}
      </div>
    );
  }

  return (
    <ViewerPanel
      onClose={onClose}
      closeRef={closeButtonRef}
      openedFrom={openedFrom}
      ariaLabel={`Outfit: ${outfit.name}`}
    >
      {/* The art clips its contents to its rounded square; the overlays sit
          outside that clip so the quality menu, which opens upward out of the
          stage, is not cut off by the corners. */}
      <div className="outfit-viewer-stage" data-view={view}>
        <OutfitStageSwitch view={view} onChange={changeView} signal={signal} idBase={idBase} disabled={refining && !processing} />
        <div className="outfit-stage-panel" role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${view}`}>
          <div className="viewer-art outfit-viewer-art">{art}</div>
          {overlay}
          {onModel && modelKind === "photo" && (
            <RefineComposer
              open={refining && !processing}
              onClose={() => setRefining(false)}
              originRef={refineChipRef}
              note={note}
              onNoteChange={setNote}
              busy={busy}
              onGenerate={generate}
              tier={tier}
              tiers={tiers}
              onTierChange={chooseTier}
              premiumAllowed={premiumAllowed}
              disabled={!tierReady}
            />
          )}
        </div>
      </div>
      {/* Why the last photo failed: part of On model, under the stage and
          clear of the title (it used to sit right on top of it). */}
      {onModel && failed && (
        <div className="outfit-model-error">
          <StageError message={generateError || outfit.modeledError} />
        </div>
      )}

      <div className="viewer-details editing">
        <EditableTitle
          value={outfit.name}
          placeholder="Outfit"
          onChange={(name) => onRename(outfit, name)}
          ariaLabel="Outfit name"
        />
        {outfit.description && (
          <div className="outfit-style-summary">
            <p className="outfit-style-description">{outfit.description}</p>
            {!!outfit.tags?.length && (
              <div className="outfit-style-tags">
                {outfit.tags.map((tag) => <span key={tag} className="outfit-style-tag">{tag}</span>)}
              </div>
            )}
          </div>
        )}
        {missing > 0 && (
          <p className="outfit-outdated">
            {pieces.length
              ? `Out of date: ${missing === 1 ? "1 piece is" : `${missing} pieces are`} no longer in your wardrobe. Edit the outfit first to remove ${missing === 1 ? "it" : "them"}, then make a new photo.`
              : "Out of date: none of this outfit’s pieces are in your wardrobe any more. Delete it, or Edit to pick new pieces."}
            {outfit.modeledImage && " The photo shows the old pieces."}
          </p>
        )}
        <p className="details-label outfit-viewer-count">
          <span>{pieces.length} {pieces.length === 1 ? "piece" : "pieces"}</span>
          {wornLabel && <span className="outfit-viewer-worn">{wornLabel}</span>}
        </p>
        <div className="outfit-viewer-pieces-grid">
          {pieces.map((item) => (
            <div className="outfit-viewer-piece-tile" key={item.id} title={item.name}>
              <OptimizedImage src={item.thumbnail || item.image} alt="" sizes="72px" />
            </div>
          ))}
        </div>

        <PanelActions
          onDelete={() => onDelete(outfit.id)}
          onCancel={() => onEdit(outfit)}
          cancelLabel={<><PencilSimple size={15} weight="regular" aria-hidden="true" /> Edit</>}
          onConfirm={() => wearReady && !wornToday && onWear(outfit)}
          confirmDisabled={!wearReady || wornToday}
          confirmIcon={<CheckCircle size={15} weight={wornToday ? "fill" : "regular"} aria-hidden="true" />}
          confirmLabel={wornToday ? "Worn today" : "Wore it today"}
        />
      </div>
    </ViewerPanel>
  );
}

// One nudge at a time, as a card in the outfits grid (N2: it used to be a
// banner above it, and the outfits started halfway down a phone). It carries
// the action it is asking for: a nudge that only names a button you have to go
// find is a notification, not a nudge — so the colour one opens the quiz
// itself. The wardrobe-coverage nudges carry no button on purpose: the only
// "add" control is the page's primary (the phone's +), and a button pointing
// at another button is the same problem wearing a different hat.
// Dismissing one is remembered in browser state (dismissedNudges), as before.
function useSuggestionNudge({ items, colorProfile, onOpenColorQuiz }) {
  const [dismissError, setDismissError] = useState("");
  const browserState = useBrowserState();
  const dismissed = useMemo(() => new Set(browserState.state?.dismissedNudges || []), [browserState.state?.dismissedNudges]);

  const dismiss = async (id) => {
    if (!browserState.ready) return;
    setDismissError("");
    try {
      await updateBrowserSet("dismissedNudges", id, true);
    } catch (error) {
      setDismissError(error.message);
    }
  };

  const error = dismissError || (!browserState.ready ? browserState.error?.message || "" : "");
  if (!items || !browserState.ready) return { nudge: null, error, dismiss, ready: false };

  // Coverage, not category: a wardrobe of dresses can already make complete
  // outfits, so telling it that it "has no bottoms" would be both wrong and a
  // criticism of a wardrobe that is working fine.
  const coverages = new Set(items.map((i) => GARMENT_PART_MAP[i.part]?.coverage));
  const hasTops = coverages.has('upper') || coverages.has('full');
  const hasBottoms = coverages.has('lower') || coverages.has('full');

  let nudge = null;
  if (items.length < 15 && !dismissed.has('few-items')) {
    nudge = { id: 'few-items', title: "More pieces, better ideas", msg: "Add more clothes to your wardrobe for better outfit suggestions." };
  } else if (!hasBottoms && !dismissed.has('no-bottoms')) {
    nudge = { id: 'no-bottoms', title: "No bottoms yet", msg: "Add some for complete outfits." };
  } else if (!hasTops && !dismissed.has('no-tops')) {
    nudge = { id: 'no-tops', title: "No tops yet", msg: "Add some for complete outfits." };
  } else if (!colorProfile && !dismissed.has('no-color')) {
    nudge = {
      id: 'no-color',
      icon: 'palette',
      title: "Which colours suit you?",
      msg: "A short quiz, then every suggestion can match your skin tone.",
      actionLabel: "Take the quiz",
      onAction: onOpenColorQuiz,
    };
  }
  return { nudge, error, dismiss, ready: true };
}

/** The nudge, as a card the size of an outfit's picture. */
function NudgeCard({ nudge, onDismiss, disabled }) {
  const titleId = `outfits-nudge-${nudge.id}`;
  return (
    <aside className="outfits-nudge" aria-labelledby={titleId} data-nudge={nudge.id}>
      <div className="outfits-nudge__card">
        <span className="outfits-nudge__icon" aria-hidden="true">
          {nudge.icon === 'palette' ? <Palette size={20} weight="regular" /> : <Sparkle size={20} weight="regular" />}
        </span>
        <h3 className="outfits-nudge__title" id={titleId}>{nudge.title}</h3>
        <p className="outfits-nudge__message">{nudge.msg}</p>
        {nudge.actionLabel && nudge.onAction && (
          <button type="button" className="secondary-button outfits-nudge__action" onClick={nudge.onAction} aria-haspopup="dialog">
            {nudge.actionLabel}
          </button>
        )}
        <button type="button" className="outfits-nudge__dismiss" onClick={() => onDismiss(nudge.id)} disabled={disabled} aria-label={`Dismiss: ${nudge.title}`}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

// Where the card goes: third, after the first row of two on a phone (the
// drawing of N2), at the end of a shorter list, alone when there are none.
const NUDGE_SLOT = 2;

// The Outfits page (see overview.jsx). It declares + Outfit and Suggest outfit
// with <PageActions>; the page header draws them (N1).
// showBuilder opens the shared PiecePicker (through OutfitPicker), and
// builderOutfit is the outfit being edited, or null for a new one. All of it
// is local: an archive change remounts the whole app shell, which resets it.
export function OutfitsSection({ items, premiumAllowed = true, provider = null, colorProfile, onOpenColorQuiz, openOutfitId, onOutfitOpened, archiveGeneration }) {
  const [outfits, setOutfits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showBuilder, setShowBuilder] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [builderOutfit, setBuilderOutfit] = useState(null);
  const { isWornToday, logWear, error: wearError, ready: wearReady } = useWornToday();
  const outfitWear = useOutfitWear(archiveGeneration);
  const [viewingOutfitId, setViewingOutfitId] = useState(null);
  const [openedFrom, setOpenedFrom] = useState(null);

  useEffect(() => {
    api("/api/outfits")
      .then(setOutfits)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [archiveGeneration]);

  // Arriving from a wardrobe piece ("in 3 looks" -> this outfit). The id is set
  // before this section has finished loading its outfits, which is fine: the
  // viewer renders off a lookup that simply finds nothing until the list arrives.
  useEffect(() => {
    if (!openOutfitId) return;
    setViewingOutfitId(openOutfitId);
    setOpenedFrom(null);
    onOutfitOpened?.();
  }, [openOutfitId, onOutfitOpened]);

  const hasProcessingOutfit = outfits.some((outfit) => outfit.modeledStatus === "processing");

  // Depend only on the boolean (not the whole outfits array) so the interval isn't torn down
  // and recreated on every 1.5s poll tick just because the poll's own setOutfits call below
  // changes the outfits array reference.
  useEffect(() => {
    if (!hasProcessingOutfit) return undefined;
    const timer = setInterval(() => {
      api("/api/outfits")
        .then((fresh) => {
          const freshById = Object.fromEntries(fresh.map((outfit) => [outfit.id, outfit]));
          setOutfits((current) => current.map((outfit) => {
            const next = freshById[outfit.id];
            return next ? { ...outfit, modeledImage: next.modeledImage, modeledStatus: next.modeledStatus, modeledError: next.modeledError, modeledTier: next.modeledTier, description: next.description, tags: next.tags } : outfit;
          }));
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [hasProcessingOutfit]);

  const itemMap = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item])), [items]);
  // The wear signal is per piece; pieces no longer in the wardrobe weren't worn.
  // A logged wear refreshes "last worn", so the card stays right past midnight.
  const wearOutfit = (outfit) => logWear({ ...outfit, itemIds: (outfit.itemIds || []).filter((id) => itemMap[id]) })
    .then((logged) => { if (logged) outfitWear.refresh(); });

  const generateOutfitModeled = async (outfit, tier, prompt) => {
    const response = await fetch(`/api/outfits/${outfit.id}/modeled`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, prompt }),
    });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(value.error || "Could not start generating a model photo.");
    setOutfits((current) => current.map((item) => item.id === outfit.id
      ? { ...item, modeledStatus: value.modeledStatus, modeledError: value.modeledError, modeledTier: value.modeledTier }
      : item));
  };

  // The picker's ViewerPanel captures the focused trigger (Chrome focuses a
  // button on click) and hands focus back to it on close.
  const openNewOutfit = () => {
    if (!items.length) return;
    setBuilderOutfit(null);
    setShowBuilder(true);
  };
  const openEditOutfit = (outfit) => { setViewingOutfitId(null); setBuilderOutfit(outfit); setShowBuilder(true); };
  const openSuggestions = () => setShowSuggestions(true);
  // builderOutfit resets on every close so a stale edit target never lingers
  // into the next "new". Edit is only reachable from the viewer, so closing
  // an edit (saved or not) goes back to that viewer, like "back".
  const closeBuilder = () => {
    const returnId = builderOutfit?.id;
    setBuilderOutfit(null);
    setShowBuilder(false);
    if (returnId) { setOpenedFrom(null); setViewingOutfitId(returnId); }
  };

  const saveOutfit = async (draft) => {
    const saved = builderOutfit
      ? await api(`/api/outfits/${builderOutfit.id}`, { method: "PATCH", body: JSON.stringify(draft) })
      : await api("/api/outfits", { method: "POST", body: JSON.stringify(draft) });
    setOutfits((current) => builderOutfit
      ? current.map((outfit) => outfit.id === saved.id ? saved : outfit)
      : [...current, saved]);
    closeBuilder();
  };

  const deleteOutfit = async (id) => {
    try {
      await api(`/api/outfits/${id}`, { method: "DELETE" });
      setOutfits((current) => current.filter((outfit) => outfit.id !== id));
      setViewingOutfitId((current) => current === id ? null : current);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const renameOutfit = async (outfit, name) => {
    if (!name) return;
    try {
      const saved = await api(`/api/outfits/${outfit.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setOutfits((current) => current.map((item) => item.id === saved.id ? saved : item));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const viewingOutfit = outfits.find((outfit) => outfit.id === viewingOutfitId) || null;

  const nudgeState = useSuggestionNudge({ items, colorProfile, onOpenColorQuiz });
  // An empty wardrobe already has the page's empty message saying the same thing.
  const nudgeCard = nudgeState.nudge && items.length > 0 && <NudgeCard key={nudgeState.nudge.id} nudge={nudgeState.nudge} onDismiss={nudgeState.dismiss} disabled={!nudgeState.ready} />;
  const renderOutfit = (outfit) => (
    <OutfitCard
      key={outfit.id}
      outfit={outfit}
      itemMap={itemMap}
      onOpen={(id, element) => { setOpenedFrom(element); setViewingOutfitId(id); }}
      wornToday={isWornToday(outfit.id)}
      wearReady={wearReady}
      onWear={wearOutfit}
      lastWornAt={outfitWear.lastWornAt(outfit.id)}
      lastWornKnown={outfitWear.known}
    />
  );

  return (
    <section className="outfits-section" aria-label="Outfits">
      {/* N1: the title (with this count) and these actions are the page header's. */}
      <PageActions
        count={loading ? undefined : outfits.length}
        secondary={[{ id: "suggest-outfit", label: "Suggest outfit", shortLabel: "Suggest", icon: Lightbulb, ai: true, haspopup: "dialog", disabled: items.length < 5, onActivate: openSuggestions }]}
        primary={{
          id: "new-outfit", label: "Outfit", icon: Plus, haspopup: "dialog", onActivate: openNewOutfit, disabled: !items.length,
          hint: items.length ? undefined : "Add pieces to your wardrobe first",
          ariaLabel: items.length ? "New outfit" : "New outfit, Add pieces to your wardrobe first",
        }}
      />

      {nudgeState.error && <p className="status error" role="alert">{nudgeState.error}</p>}

      <PageStatus
        loading={loading}
        error={error || wearError}
        empty={!items.length}
        emptyMessage="Import some wardrobe pieces first, then come back to build outfits."
        filterEmpty={!!items.length && !outfits.length}
        filterEmptyMessage="No outfits yet — combine pieces from your wardrobe into a look."
        noun="outfits"
        className="mx-0"
      />

      {(!!outfits.length || (nudgeCard && !loading)) && (
        <section className="outfits-grid">
          {outfits.slice(0, NUDGE_SLOT).map(renderOutfit)}
          {nudgeCard}
          {outfits.slice(NUDGE_SLOT).map(renderOutfit)}
        </section>
      )}

      {viewingOutfit && (
        <OutfitViewer
          key={viewingOutfit.id}
          outfit={viewingOutfit}
          openedFrom={openedFrom}
          itemMap={itemMap}
          onClose={() => setViewingOutfitId(null)}
          onEdit={openEditOutfit}
          onDelete={deleteOutfit}
          onGenerateModeled={generateOutfitModeled}
          onRename={renameOutfit}
          premiumAllowed={premiumAllowed}
          provider={provider}
          wornToday={isWornToday(viewingOutfit.id)}
          wearReady={wearReady}
          onWear={wearOutfit}
          lastWornAt={outfitWear.lastWornAt(viewingOutfit.id)}
          lastWornKnown={outfitWear.known}
        />
      )}

      {/* + Outfit is disabled with no pieces; an edit still renders so it can be closed. */}
      {showBuilder && (items.length > 0 || builderOutfit) && (
        <OutfitPicker key={builderOutfit?.id || "new"} items={items} outfit={builderOutfit} onCancel={closeBuilder} onSave={saveOutfit} />
      )}

      {showSuggestions && (
        <SuggestionPanel
          items={items}
          onSaveOutfit={async (draft) => {
            const saved = await api("/api/outfits", { method: "POST", body: JSON.stringify(draft) });
            setOutfits((current) => [...current, saved]);
            return saved;
          }}
          onClose={() => setShowSuggestions(false)}
        />
      )}
    </section>
  );
}
