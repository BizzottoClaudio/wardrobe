import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, CaretRight, Check, MagicWand, SpinnerGap, Trash, UploadSimple, X } from "@phosphor-icons/react";
import { OptimizedImage } from "./OptimizedImage.jsx";
import { api } from "./api.js";
import { BASE_GARMENT_CATEGORIES, CATEGORY_LABEL, TYPE_MAP } from "./categories.js";
import { ItemViewer } from "./item-editor.jsx";
import { ViewerPanel } from "./components/ViewerPanel.jsx";
import { PanelActions } from "./components/PanelActions.jsx";
import { PageStatus } from "./components/PageStatus.jsx";
import { EditableTitle } from "./components/EditableTitle.jsx";
import { GenerateButton } from "./components/ModelPhotoControls.jsx";
import { itemMetaLine } from "./item-sheet.js";
import { useViewerKeyboard } from "./hooks/useViewerKeyboard.js";
import "./inspo.css";
import "./wishlist.css";

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });

// ─── InspoImporter ────────────────────────────────────────────────────────────
function InspoImporter({ onClose, onImported }) {
  const closeButtonRef = useRef(null);
  const [tab, setTab] = useState("url"); // "url" | "drop"
  const [urlText, setUrlText] = useState("");
  const [dropQueue, setDropQueue] = useState([]); // [{ name, dataUrl }]
  const [over, setOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState([]);
  const fileInputRef = useRef(null);

  useViewerKeyboard(onClose, closeButtonRef);

  const addFiles = useCallback(async (files) => {
    const images = [...files].filter((f) => f.type.startsWith("image/"));
    const encoded = await Promise.all(images.map(async (f) => ({ name: f.name, dataUrl: await fileToDataUrl(f) })));
    setDropQueue((q) => [...q, ...encoded]);
  }, []);

  const onDrop = useCallback((event) => {
    event.preventDefault();
    setOver(false);
    addFiles(event.dataTransfer.files);
  }, [addFiles]);

  const onDragOver = (event) => { event.preventDefault(); setOver(true); };
  const onDragLeave = () => setOver(false);

  const removeQueued = (index) => setDropQueue((q) => q.filter((_, i) => i !== index));

  const submit = async () => {
    setImportErrors([]);
    setImporting(true);

    let entries = [];

    if (tab === "url") {
      const urls = urlText.split("\n").map((l) => l.trim()).filter(Boolean);
      if (!urls.length) { setImporting(false); return; }
      entries = urls.map((url) => ({ url }));
    } else {
      if (!dropQueue.length) { setImporting(false); return; }
      entries = dropQueue.map((item) => ({ imageDataUrl: item.dataUrl }));
    }

    try {
      const result = await api("/api/inspo", {
        method: "POST",
        body: JSON.stringify({ entries }),
      });
      if (result.errors?.length) {
        setImportErrors(result.errors.map((e) => e.error));
      }
      if (result.created?.length) {
        onImported(result.created);
        if (!result.errors?.length) onClose();
        else {
          // partial success — clear what worked
          if (tab === "url") {
            const failedUrls = new Set(result.errors.map((e) => e.input?.url).filter(Boolean));
            setUrlText([...failedUrls].join("\n"));
          } else {
            setDropQueue([]);
          }
        }
      }
    } catch (error) {
      setImportErrors([error.message]);
    } finally {
      setImporting(false);
    }
  };

  const canSubmit = tab === "url" ? urlText.trim().length > 0 : dropQueue.length > 0;

  return (
    <ViewerPanel title="Add Inspo" ariaLabel="Add inspiration" onClose={onClose} closeRef={closeButtonRef} entryClassName="inspo-importer-entry">
      <div className="inspo-importer-body">
        <nav className="inspo-tabs">
          <button type="button" className={tab === "url" ? "active" : ""} onClick={() => setTab("url")}>From URLs</button>
          <button type="button" className={tab === "drop" ? "active" : ""} onClick={() => setTab("drop")}>Drop images</button>
        </nav>

        {tab === "url" && (
          <div className="inspo-url-field">
            <label htmlFor="inspo-urls">Image URLs</label>
            <textarea
              id="inspo-urls"
              value={urlText}
              onChange={(e) => setUrlText(e.target.value)}
              placeholder={"https://i.pinimg.com/736x/…\nhttps://…\nhttps://…"}
              spellCheck={false}
            />
            <p className="inspo-url-hint">Paste one image URL per line. Any public image link works — Pinterest, Instagram saves, or any site.</p>
          </div>
        )}

        {tab === "drop" && (
          <>
            <div
              className={`inspo-dropzone${over ? " over" : ""}`}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              aria-label="Drop images here or click to browse"
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                aria-hidden="true"
                tabIndex={-1}
                onChange={(e) => addFiles(e.target.files)}
              />
              <UploadSimple size={28} weight="light" aria-hidden="true" style={{ color: "var(--ink-muted)" }} />
              <div className="inspo-dropzone-label">
                <strong>Drop images here</strong>
                or click to browse
              </div>
            </div>

            {dropQueue.length > 0 && (
              <div className="inspo-queue">
                {dropQueue.map((item, index) => (
                  <div className="inspo-queue-item" key={index}>
                    <img className="inspo-queue-thumb" src={item.dataUrl} alt="" />
                    <span className="inspo-queue-name">{item.name}</span>
                    <button className="icon-button inspo-queue-remove" type="button" onClick={() => removeQueued(index)} aria-label={`Remove ${item.name}`}>
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {importErrors.length > 0 && (
          <p className="inspo-import-errors">
            {importErrors.map((e, i) => <span key={i} style={{ display: "block" }}>{e}</span>)}
          </p>
        )}

        <PanelActions onCancel={onClose}>
          <button className="primary-button" type="button" onClick={submit} disabled={importing || !canSubmit}>
            {importing ? <><SpinnerGap size={14} className="top-action__spinner" aria-hidden="true" /> Importing…</> : <><Check size={14} weight="bold" aria-hidden="true" /> Import</>}
          </button>
        </PanelActions>
      </div>
    </ViewerPanel>
  );
}

// ─── PinCard ──────────────────────────────────────────────────────────────────
// Styled like GalleryItem (title outside the card, no inline actions) so the
// Looks row reads as the same family as the wardrobe grid — the only
// difference is a cover-fit photo instead of a contain-fit cutout. Detect/re-detect and editing live in PinViewer now,
// not as buttons sitting in the grid.
function PinCard({ pin, index, wishlistCount, onOpen }) {
  const categoryLabel = pin.category ? (CATEGORY_LABEL[pin.category] || pin.category) : "Unclassified";
  const isProcessing = pin.detectStatus === "processing";

  return (
    <button
      className="gallery-item"
      type="button"
      onClick={(event) => onOpen(pin.id, event.currentTarget)}
      aria-label={`View ${pin.name || "inspo pin"}`}
      style={{ "--stagger-index": Math.min(index, 11) }}
      data-testid={`inspo-pin-${pin.id}`}
    >
      <span className="gallery-item__art gallery-item__art--photo">
        <OptimizedImage
          src={pin.image}
          alt=""
          sizes="(max-width: 520px) calc(50vw - 16px), (max-width: 860px) calc(33vw - 18px), 220px"
        />
      </span>
      <span className="gallery-item__label">
        <span className="gallery-item__name">{pin.name || (pin.category ? "Unnamed" : "Tap to identify")}</span>
        <span className="gallery-item__type">
          {isProcessing ? "Detecting…" : categoryLabel}
          {!!wishlistCount && !isProcessing && ` · ${wishlistCount} saved`}
        </span>
      </span>
    </button>
  );
}

// ─── PinViewer ────────────────────────────────────────────────────────────────
// The detail of one look (I2 · A). Its name and when it was added, then the
// photo whole — contained, never cropped, and with nothing floating over it —
// and beside it the pieces detected in it, each a tile that opens that wish, so
// "3 in wishlist" finally says which three. Category and notes follow as rows,
// like a garment's details, and the only footer is Delete look: the ✕ in the
// corner is the one way to close. Every field saves on its own.
//
// Detection is the panel's one generation. While nothing has been found it is
// the primary action, in the pieces' place; once pieces are there it shrinks to
// a small "Re-detect items" under them.
export function PinViewer({ pin, pieces = [], onClose, onSave, onDelete, onDetect, onOpenItem = () => {}, openedFrom }) {
  const closeButtonRef = useRef(null);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState("");
  // Set while the look is being deleted: the notes row saves what was typed as
  // the panel unmounts, and a look that is gone has nothing left to save to.
  const deleting = useRef(false);

  useViewerKeyboard(onClose, closeButtonRef);

  const busy = detecting || pin.detectStatus === "processing";
  const failed = pin.detectStatus === "error";
  const name = pin.name || "";
  const added = itemMetaLine({ createdAt: pin.createdAt });

  const patch = async (fields) => {
    if (deleting.current) return;
    setError("");
    try {
      const updated = await api(`/api/inspo/${pin.id}`, { method: "PATCH", body: JSON.stringify(fields) });
      onSave(updated);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDetect = async () => {
    setDetecting(true);
    setError("");
    try {
      const updated = await onDetect(pin.id);
      onSave(updated);
    } catch (detectError) {
      setError(detectError.message || "Could not start detecting items.");
    } finally {
      setDetecting(false);
    }
  };

  return (
    <ViewerPanel
      ariaLabel={`Look: ${name || "untitled"}`}
      onClose={onClose}
      closeRef={closeButtonRef}
      openedFrom={openedFrom}
      entryClassName="inspo-look-entry"
      panelClassName="inspo-look"
    >
      <header className="item-heading inspo-look__head">
        <EditableTitle value={name} placeholder="Unnamed look" ariaLabel="Look name" onChange={(next) => patch({ name: next })} />
        {added && <p className="item-meta">{added}</p>}
      </header>

      <div className="inspo-look__main">
        <div className="inspo-look__photo">
          <OptimizedImage
            className="inspo-look__img"
            src={pin.image}
            alt={name ? `${name}, the inspiration photo` : "Inspiration photo"}
            sizes="(max-width: 860px) 100vw, 280px"
            priority
          />
        </div>
        <LookPieces
          pieces={pieces}
          busy={busy}
          failed={failed}
          failure={pin.detectError}
          onDetect={handleDetect}
          onOpenItem={onOpenItem}
        />
      </div>

      <div className="inspo-look__rows">
        <CategoryRow value={pin.category} onChange={(category) => patch({ category })} />
        <NotesRow key={pin.id} value={pin.notes || ""} onSave={(notes) => patch({ notes })} />
      </div>

      {error && <p className="status error inspo-look__error" role="alert">{error}</p>}

      <div className="inspo-look__foot">
        <button
          className="delete-button"
          type="button"
          onClick={async () => {
            deleting.current = true;
            // onDelete answers whether the look is gone; if not, the panel stays and
            // its fields save again.
            if (!(await onDelete(pin.id))) deleting.current = false;
          }}
        >
          <Trash size={15} aria-hidden="true" /> Delete look
        </button>
      </div>
    </ViewerPanel>
  );
}

// The pieces detected in a look: tiles while there are some, the empty state
// with its one action while there are none. A failed detection says why, and its
// retry is the primary action again even over pieces already saved.
function LookPieces({ pieces, busy, failed, failure, onDetect, onOpenItem }) {
  const headingId = useId();
  const found = pieces.length > 0;
  let action;
  if (busy) {
    action = (
      <p className="inspo-look__status" role="status">
        <SpinnerGap size={15} className="modeled-photo-spinner" aria-hidden="true" /> Detecting items…
      </p>
    );
  } else if (found && !failed) {
    action = (
      <button type="button" className="inspo-look__redetect" onClick={onDetect}>
        <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" /> Re-detect items
      </button>
    );
  } else {
    action = (
      <GenerateButton
        icon={<MagicWand size={16} weight="bold" aria-hidden="true" />}
        label={failed ? "Retry detecting items" : "Detect items"}
        onGenerate={onDetect}
      />
    );
  }

  return (
    <section className={`inspo-look__pieces${found ? "" : " is-empty"}`} aria-labelledby={headingId} aria-busy={busy || undefined}>
      <h3 id={headingId} className="inspo-look__label">Found in this look</h3>
      {found ? (
        <ul className="inspo-look-pieces">
          {pieces.map((item) => <LookPiece key={item.id} item={item} onOpen={onOpenItem} />)}
        </ul>
      ) : !busy && (
        <p className="inspo-look__empty">
          Nothing detected yet. Detect items finds the pieces in this photo and saves them to your wishlist.
        </p>
      )}
      {failed && !busy && <p className="inspo-look__failure" role="alert">{failure || "Detection failed."}</p>}
      {action}
    </section>
  );
}

function LookPiece({ item, onOpen }) {
  const type = TYPE_MAP[item.part];
  const name = item.name || type?.singular || "Wishlist piece";
  const photo = item.thumbnail || item.image;
  const note = item.generateStatus === "processing" ? "Making the cutout…" : item.generateStatus === "error" ? "No cutout yet" : "";
  return (
    <li className="inspo-look-piece">
      <button
        type="button"
        className="inspo-look-piece__open"
        onClick={(event) => onOpen(item.id, event.currentTarget)}
        aria-label={`View ${name}${note ? `, ${note.toLowerCase()}` : ""}`}
        data-part={item.part}
        data-testid={`inspo-look-piece-${item.id}`}
      >
        <span className="inspo-look-piece__art" aria-hidden="true">
          {photo && <OptimizedImage src={photo} alt="" sizes="64px" />}
        </span>
        <span className="inspo-look-piece__name">{name}</span>
        {note && <span className="inspo-look-piece__note">{note}</span>}
      </button>
    </li>
  );
}

// A row, like a garment's details: the label, the value, a caret. The real
// select lies over the whole row, so a phone opens its native picker and a
// keyboard gets a plain select. A category stored by an older version (Full
// look) keeps its own option instead of silently reading as the first one.
function CategoryRow({ value, onChange }) {
  const known = !value || BASE_GARMENT_CATEGORIES.some((c) => c.id === value);
  const label = value ? (CATEGORY_LABEL[value] || value) : "";
  return (
    <div className="inspo-look-row inspo-look-row--select">
      <span className="inspo-look-row__label" aria-hidden="true">Category</span>
      <span className={`inspo-look-row__value${label ? "" : " is-placeholder"}`} aria-hidden="true">{label || "Choose a category"}</span>
      <CaretRight className="inspo-look-row__caret" size={13} weight="bold" aria-hidden="true" />
      <select
        className="inspo-look-row__select"
        aria-label="Category"
        value={value || ""}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">No category</option>
        {!known && <option value={value}>{label}</option>}
        {BASE_GARMENT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </div>
  );
}

// Notes write straight into their row and save when the field is left. Escape
// closes the panel without a blur, so whatever was typed is saved on the way out.
function NotesRow({ value, onSave }) {
  const [notes, setNotes] = useState(value);
  const latest = useRef({ notes, value, onSave });
  useLayoutEffect(() => { latest.current = { notes, value, onSave }; });
  useEffect(() => () => {
    const { notes: typed, value: saved, onSave: save } = latest.current;
    if (typed !== saved) save(typed);
  }, []);

  return (
    <label className="inspo-look-row inspo-look-row--notes">
      <span className="inspo-look-row__label">Notes</span>
      <textarea
        className="inspo-look-row__textarea"
        value={notes}
        rows={1}
        onChange={(event) => setNotes(event.target.value)}
        onBlur={() => { if (notes !== value) onSave(notes); }}
        placeholder="What you like about it, where you saw it…"
      />
    </label>
  );
}

// ─── WishCard ─────────────────────────────────────────────────────────────────
// A wishlist piece as a wide card: the cutout on its little stage, name and
// type, and underneath the look it was detected out of — a thumbnail of that
// photo and its name — so the page answers "where did I see this?" without a
// filter or a second screen. A piece whose photo was deleted says so instead of
// pointing at nothing.
function WishCard({ item, source, sourceMissing, index, selected, retrying, onOpen, onRetry }) {
  const type = TYPE_MAP[item.part];
  const name = item.name || type?.singular || "Wishlist piece";
  const isProcessing = item.generateStatus === "processing";
  const isError = item.generateStatus === "error";
  const sourceName = source ? (source.name || "an untitled look") : "";
  const photo = item.thumbnail || item.image;

  return (
    <li
      className={`inspo-wish${selected ? " selected" : ""}${isError ? " is-failed" : ""}`}
      style={{ "--stagger-index": Math.min(index, 11) }}
    >
      <button
        type="button"
        className="inspo-wish__open"
        onClick={(event) => onOpen(item.id, event.currentTarget)}
        aria-label={`View ${name}${sourceName ? `, from ${sourceName}` : ""}`}
        aria-pressed={selected}
        data-part={item.part}
        data-testid={`inspo-wish-${item.id}`}
      >
        <span className="inspo-wish__art" aria-hidden="true">
          {photo && <OptimizedImage src={photo} alt="" sizes="88px" />}
        </span>
        <span className="inspo-wish__text">
          <span className="inspo-wish__name">{name}</span>
          <span className="inspo-wish__type">{isProcessing ? "Making the cutout…" : (type?.label || "Other")}</span>
          {source ? (
            <span className="inspo-wish__source">
              <OptimizedImage className="inspo-wish__source-photo" src={source.image} alt="" sizes="24px" />
              <span className="inspo-wish__source-name">from {sourceName}</span>
            </span>
          ) : sourceMissing ? (
            <span className="inspo-wish__source inspo-wish__source--gone">Its photo was deleted</span>
          ) : null}
        </span>
      </button>
      {isError && (
        <button
          type="button"
          className="wishlist-retry-badge inspo-wish__retry"
          onClick={(event) => onRetry(event, item.id)}
          disabled={retrying}
          aria-label={`Retry generating a clean image for ${name}`}
          title={item.generateError || "Cutout generation failed"}
        >
          {retrying
            ? <SpinnerGap size={13} className="wishlist-retry-spinner" aria-hidden="true" />
            : <ArrowCounterClockwise size={13} aria-hidden="true" />}
          Retry
        </button>
      )}
    </li>
  );
}

function SectionHeading({ id, title, count }) {
  return (
    <header className="gallery-header inspo-section__head">
      <h2 id={id} className="inspo-section__title">
        {title} <span className="inspo-section__count">{count}</span>
      </h2>
    </header>
  );
}

// ─── InspoBoard ───────────────────────────────────────────────────────────────
// The whole page, one scroll: the looks you saved on top, the pieces detected
// out of them below. Pins and wishlist pieces are one pipeline, not two
// features — a piece only ever comes from detecting it in a pin (see
// detectAndCreateWishlistItems in scripts/wishlist-api.mjs; there is no
// standalone "add to wishlist" route) — so each piece carries the photo it came
// from, joined here on `sourcePinId`. There are no filters: the category pills
// that used to sit on top hid one half of the page or the other, and a board of
// a few dozen things reads fine whole. Pure, so it renders in tests.
export function InspoBoard({
  pins,
  wishlistItems,
  loading = false,
  error = "",
  selectedItemId = null,
  retryingId = null,
  onOpenPin = () => {},
  onOpenItem = () => {},
  onRetryItem = () => {},
  children,
}) {
  const pinsById = new Map(pins.map((pin) => [pin.id, pin]));
  const wishlistCounts = {};
  for (const item of wishlistItems) {
    if (item.sourcePinId) wishlistCounts[item.sourcePinId] = (wishlistCounts[item.sourcePinId] || 0) + 1;
  }
  const empty = !pins.length && !wishlistItems.length;
  const showSections = !loading && !empty;

  return (
    <main className="gallery-pane inspo-board">
      <PageStatus
        loading={loading}
        error={error}
        empty={empty}
        emptyMessage="Add a photo you like to start your board. The pieces in it get detected and saved to your wishlist."
        noun="inspo"
      />

      {showSections && (
        <>
          <section className="inspo-section inspo-section--looks" aria-labelledby="inspo-looks-title">
            <SectionHeading id="inspo-looks-title" title="Looks" count={pins.length} />
            {pins.length ? (
              <div className="gallery-grid inspo-looks-grid">
                {pins.map((pin, index) => (
                  <PinCard
                    key={pin.id}
                    pin={pin}
                    index={index}
                    wishlistCount={wishlistCounts[pin.id] || 0}
                    onOpen={onOpenPin}
                  />
                ))}
              </div>
            ) : (
              <p className="inspo-section__empty">No looks yet. Add a photo you like and it shows up here.</p>
            )}
          </section>

          <section className="inspo-section inspo-section--wishlist" aria-labelledby="inspo-wishlist-title">
            <SectionHeading id="inspo-wishlist-title" title="Wishlist" count={wishlistItems.length} />
            {wishlistItems.length ? (
              <ul className="inspo-wish-grid">
                {wishlistItems.map((item, index) => {
                  const source = item.sourcePinId ? pinsById.get(item.sourcePinId) || null : null;
                  return (
                    <WishCard
                      key={item.id}
                      item={item}
                      source={source}
                      sourceMissing={!!item.sourcePinId && !source}
                      index={index}
                      selected={selectedItemId === item.id}
                      retrying={retryingId === item.id}
                      onOpen={onOpenItem}
                      onRetry={onRetryItem}
                    />
                  );
                })}
              </ul>
            ) : (
              <p className="inspo-section__empty">
                Nothing on your wishlist yet. Open a look and choose Detect items to save the pieces you like.
              </p>
            )}
          </section>
        </>
      )}

      {children}
    </main>
  );
}

// ─── Inspo (main page) ────────────────────────────────────────────────────────
export function Inspo({ showImporter, onImporterClose }) {
  const [pins, setPins] = useState([]);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPinId, setSelectedPinId] = useState(null);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [openedFrom, setOpenedFrom] = useState(null);
  const [returnToPinId, setReturnToPinId] = useState(null);
  const openItem = useCallback((id, element) => { setOpenedFrom(element); setReturnToPinId(null); setSelectedItemId(id); }, []);
  const openPin = useCallback((id, element) => { setOpenedFrom(element); setSelectedPinId(id); }, []);
  const [retryingId, setRetryingId] = useState(null);

  useEffect(() => {
    Promise.all([api("/api/inspo"), api("/api/wishlist")])
      .then(([loadedPins, loadedItems]) => { setPins(loadedPins); setWishlistItems(loadedItems); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Poll while a pin is detecting or a piece is still generating its cutout
  useEffect(() => {
    const pinsBusy = pins.some((p) => p.detectStatus === "processing");
    const itemsBusy = wishlistItems.some((item) => item.generateStatus === "processing");
    if (!pinsBusy && !itemsBusy) return undefined;
    const timer = setInterval(() => {
      Promise.all([api("/api/inspo"), api("/api/wishlist")])
        .then(([freshPins, freshItems]) => {
          const freshPinsById = Object.fromEntries(freshPins.map((p) => [p.id, p]));
          setPins((current) => current.map((p) => {
            const next = freshPinsById[p.id];
            return next ? { ...p, category: next.category, name: next.name, colors: next.colors, detectStatus: next.detectStatus, detectError: next.detectError } : p;
          }));
          const freshItemsById = Object.fromEntries(freshItems.map((item) => [item.id, item]));
          setWishlistItems((current) => {
            const currentIds = new Set(current.map((item) => item.id));
            const updated = current.map((item) => freshItemsById[item.id] || item);
            const created = freshItems.filter((item) => !currentIds.has(item.id));
            return created.length ? [...updated, ...created] : updated;
          });
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [pins, wishlistItems]);

  const selectedPin = pins.find((p) => p.id === selectedPinId) || null;
  const selectedItem = wishlistItems.find((item) => item.id === selectedItemId) || null;
  const selectedPinPieces = selectedPin ? wishlistItems.filter((item) => item.sourcePinId === selectedPin.id) : [];

  // A piece opened from its look hands the panel over to the piece, and closing
  // the piece brings the look back: the look is where the user came from. Two
  // panels stacked would also both answer one Escape.
  const openPieceFromPin = useCallback((id) => {
    setReturnToPinId(selectedPinId);
    setSelectedPinId(null);
    setOpenedFrom(null);
    setSelectedItemId(id);
  }, [selectedPinId]);
  const closeItem = () => {
    setSelectedItemId(null);
    if (returnToPinId && pins.some((p) => p.id === returnToPinId)) setSelectedPinId(returnToPinId);
    setReturnToPinId(null);
  };

  const handleImported = (created) => {
    setPins((current) => [...current, ...created]);
  };

  const handleDetect = async (id) => {
    const updated = await api(`/api/inspo/${id}/detect`, { method: "POST" });
    setPins((current) => current.map((p) => p.id === id ? updated : p));
    return updated;
  };

  const handlePinSave = (updated) => {
    setPins((current) => current.map((p) => p.id === updated.id ? updated : p));
  };

  const handlePinDelete = async (id) => {
    try {
      await api(`/api/inspo/${id}`, { method: "DELETE" });
      setPins((current) => current.filter((p) => p.id !== id));
      setSelectedPinId(null);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const saveItem = async (updatedItem) => {
    const saved = await api(`/api/wishlist/${updatedItem.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: updatedItem.name, part: updatedItem.part, color: updatedItem.color, secondaryColor: updatedItem.secondaryColor, tags: updatedItem.tags }),
    });
    setWishlistItems((current) => current.map((item) => item.id === saved.id ? saved : item));
  };

  const deleteItem = async (id) => {
    try {
      await api(`/api/wishlist/${id}`, { method: "DELETE" });
      setWishlistItems((current) => current.filter((item) => item.id !== id));
      closeItem();
    } catch (e) {
      setError(e.message);
    }
  };

  const retryItem = async (event, id) => {
    event.stopPropagation();
    setRetryingId(id);
    try {
      const updated = await api(`/api/wishlist/${id}/retry`, { method: "POST" });
      setWishlistItems((current) => current.map((item) => item.id === id ? updated : item));
    } catch (e) {
      setError(e.message);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <InspoBoard
      pins={pins}
      wishlistItems={wishlistItems}
      loading={loading}
      error={error}
      selectedItemId={selectedItemId}
      retryingId={retryingId}
      onOpenPin={openPin}
      onOpenItem={openItem}
      onRetryItem={retryItem}
    >
      {showImporter && (
        <InspoImporter
          onClose={onImporterClose}
          onImported={handleImported}
        />
      )}

      {selectedPin && (
        <PinViewer
          pin={selectedPin}
          openedFrom={openedFrom}
          pieces={selectedPinPieces}
          onOpenItem={openPieceFromPin}
          onClose={() => setSelectedPinId(null)}
          onSave={handlePinSave}
          onDelete={handlePinDelete}
          onDetect={handleDetect}
        />
      )}

      {selectedItem && (
        <ItemViewer
          item={selectedItem}
          openedFrom={openedFrom}
          onClose={closeItem}
          onSave={saveItem}
          onDelete={deleteItem}
          deleteLabel="Delete from wishlist"
          showModeledPhoto={false}
        />
      )}
    </InspoBoard>
  );
}
