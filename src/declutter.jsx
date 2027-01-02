import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowSquareOut, Copy, HandHeart, Tag, ArrowCounterClockwise, Check } from "@phosphor-icons/react";
import { OptimizedImage } from "./OptimizedImage.jsx";
import { ViewerPanel } from "./components/ViewerPanel.jsx";
import { useViewerKeyboard } from "./hooks/useViewerKeyboard.js";
import { GARMENT_PART_MAP } from "../shared/garments.mjs";
// The one colour-name function, shared with the server, so a listing names a
// colour exactly as the item panel and the outfit suggester do.
import { colorName } from "../shared/colors.mjs";
import { updateBrowserSet, useBrowserState } from "./browser-state.js";
import { ownedFact, outfitsFact, putOff, reviewProgress, reviewQueue, shortcutFor, wornFact } from "./declutter-facts.js";
import "./declutter.css";

/** The listing text, in the order a marketplace form asks for it. */
export function listingText(item) {
  const part = GARMENT_PART_MAP[item.part]?.label;
  return [
    item.name,
    [part, colorName([item.color, item.secondaryColor])].filter(Boolean).join(" · "),
    item.tags?.length ? `Details: ${item.tags.join(", ")}` : null,
  ].filter(Boolean).join("\n");
}

function PieceThumb({ item }) {
  if (!item) return <div className="declutter-thumb" aria-hidden="true" />;
  return (
    <div className="declutter-thumb">
      <OptimizedImage src={item.thumbnail || item.image} alt="" sizes="96px" />
    </div>
  );
}

/**
 * The locked half of the feature — a real screen, not an empty state.
 *
 * It exists because hiding declutter until the log is deep enough makes the
 * "Wore it" button look pointless: nothing visibly depends on it. Saying plainly
 * what the app cannot know yet, and showing the weak evidence clearly marked as
 * weak, turns the wait into a path.
 */
function LockedState({ wear, itemsById, onGoToOutfits }) {
  const preview = wear.provisional.slice(0, 8);

  return (
    <div className="declutter-locked">
      <p className="declutter-lede">
        I know what you own. I don&rsquo;t yet know what you <em>wear</em>.
      </p>

      <div className="declutter-progress">
        <div
          className="declutter-progress__track"
          role="progressbar"
          aria-valuenow={wear.loggedDays}
          aria-valuemin={0}
          aria-valuemax={wear.daysNeeded}
          aria-label={`${wear.loggedDays} of ${wear.daysNeeded} days logged`}
        >
          <span
            className="declutter-progress__fill"
            style={{ inlineSize: `${Math.min(100, (wear.loggedDays / wear.daysNeeded) * 100)}%` }}
          />
        </div>
        <p className="declutter-progress__label">
          {wear.loggedDays} of {wear.daysNeeded} days logged
        </p>
      </div>

      <p className="declutter-hint">
        Tap <strong>Wore it</strong> on an outfit each time you wear one.
      </p>

      <button type="button" className="primary-button declutter-cta" onClick={onGoToOutfits}>
        Go to outfits <ArrowSquareOut size={15} weight="regular" aria-hidden="true" />
      </button>

      {!!preview.length && (
        <div className="declutter-provisional">
          <h3 className="declutter-provisional__heading">Never styled</h3>
          <p className="declutter-provisional__caveat">Which isn&rsquo;t the same as never worn.</p>
          <ul className="declutter-provisional__list">
            {preview.map((entry) => (
              <li key={entry.id} className="declutter-provisional__item">
                <PieceThumb item={itemsById[entry.id]} />
                <span className="declutter-provisional__name">{entry.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Fact({ fact, children }) {
  return (
    <li className="declutter-fact">
      <span className="declutter-fact__value">{fact.value}</span>
      {fact.detail && <span className="declutter-fact__detail">{fact.detail}</span>}
      {children}
    </li>
  );
}

/**
 * One candidate at a time, with the facts beside the photo (R1 · B): since
 * when it is here, how often it was worn, which outfits it is in. Keep is the
 * one primary decision, and a decision rather than a skip; "Decide later" is
 * the skip, and only for this session.
 */
export function TriageDeck({ candidates, itemsById, byItem, session, onDecide, onOpenOutfit, busy = false, hasPiles = false, onShowPiles }) {
  const { laterIds, setLaterIds, decidedIds, setDecidedIds } = session;
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const deckRef = useRef(null);
  const endRef = useRef(null);

  const queue = useMemo(() => reviewQueue(candidates, { laterIds, decidedIds }), [candidates, laterIds, decidedIds]);
  const progress = reviewProgress(queue, { laterIds, decidedCount: decidedIds.size });
  const current = progress.endOfQueue ? null : queue[0] || null;
  const item = current ? itemsById[current.id] : null;
  const disabled = busy || !!pending;

  const decide = useCallback(async (decision) => {
    if (!current || disabled) return;
    setError("");
    if (decision === "later") {
      setLaterIds((ids) => putOff(ids, current.id));
      return;
    }
    setPending(decision);
    try {
      const ok = await onDecide(current.id, decision);
      if (ok === false) throw new Error("not saved");
      setDecidedIds((ids) => new Set(ids).add(current.id));
    } catch {
      const where = decision === "keep" ? "as kept" : decision === "sell" ? "in the sell pile" : "in the give-away pile";
      setError(`Couldn't put ${current.name} ${where}. Nothing changed; try again.`);
    } finally {
      setPending(null);
    }
  }, [current, disabled, onDecide]);

  // The single letters, only while this deck is what the panel shows and focus
  // is in the panel (or nowhere): never while typing, never with a modifier.
  useEffect(() => {
    if (!current) return undefined;
    const onKey = (event) => {
      const decision = shortcutFor(event);
      if (!decision) return;
      const panel = deckRef.current?.closest(".viewer");
      const target = event.target;
      if (panel && target && target !== document.body && !panel.contains(target)) return;
      event.preventDefault();
      decide(decision);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, decide]);

  // Say which piece came up: the buttons stay where they are, so without this a
  // screen reader hears nothing change after a decision.
  const currentId = current?.id;
  const firstShown = useRef(true);
  useEffect(() => {
    if (firstShown.current) { firstShown.current = false; return; }
    if (current) setAnnouncement(`${progress.position} of ${progress.total}: ${current.name}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  // The end of the queue replaces the buttons focus was on: move it to the message.
  const finished = !current;
  useEffect(() => {
    if (finished && (decidedIds.size || laterIds.length)) endRef.current?.focus();
  }, [finished, decidedIds.size, laterIds.length]);

  if (!current) {
    const againCount = progress.endOfQueue ? progress.putOffCount : 0;
    return (
      <div className="declutter-deck" ref={deckRef}>
        <div className="declutter-empty">
          {againCount ? (
            <>
              <p className="declutter-empty__title" tabIndex={-1} ref={endRef}>You&rsquo;ve seen every piece.</p>
              <p>{againCount} {againCount === 1 ? "is" : "are"} left for later.</p>
              <button type="button" className="primary-button" onClick={() => setLaterIds([])}>
                Go through {againCount === 1 ? "it" : "them"} again
              </button>
            </>
          ) : decidedIds.size ? (
            <>
              <p className="declutter-empty__title" tabIndex={-1} ref={endRef}>That&rsquo;s all of them.</p>
              <p>You decided on {decidedIds.size} {decidedIds.size === 1 ? "piece" : "pieces"}.</p>
              {hasPiles && onShowPiles && (
                <button type="button" className="secondary-button" onClick={onShowPiles}>See the piles</button>
              )}
            </>
          ) : (
            <p>Nothing is going unworn.</p>
          )}
        </div>
      </div>
    );
  }

  const stats = byItem?.[current.id];
  const worn = wornFact(current.wearCount ?? stats?.wearCount ?? 0, current.lastWornAt ?? stats?.lastWornAt);
  const owned = ownedFact(current.addedAt !== undefined ? current.addedAt : item?.createdAt);
  const inOutfits = outfitsFact(current.outfits);
  const percent = progress.total ? Math.min(100, (progress.position / progress.total) * 100) : 0;

  return (
    <div className="declutter-deck" ref={deckRef}>
      <div className="declutter-deck__progress">
        <p className="declutter-deck__count" aria-hidden="true">
          {progress.position} of {progress.total}
        </p>
        <div
          className="declutter-progress__track"
          role="progressbar"
          aria-valuenow={progress.position}
          aria-valuemin={1}
          aria-valuemax={progress.total}
          aria-label={`Piece ${progress.position} of ${progress.total}`}
        >
          <span className="declutter-progress__fill" style={{ inlineSize: `${percent}%` }} />
        </div>
      </div>

      <div className="declutter-card" key={current.id}>
        <div className="declutter-card__grid">
          {item ? (
            <div className="declutter-card__art">
              <OptimizedImage src={item.modeledImage || item.image} alt={item.name} sizes="(max-width: 700px) 80vw, 260px" />
            </div>
          ) : <div className="declutter-card__art" aria-hidden="true" />}

          <ul className="declutter-facts" aria-label={`About ${current.name}`}>
            <Fact fact={worn} />
            <Fact fact={inOutfits}>
              {!!inOutfits.outfits.length && (
                <ul className="declutter-fact__outfits">
                  {inOutfits.outfits.map((outfit) => (
                    <li key={outfit.id}>
                      {onOpenOutfit ? (
                        <button
                          type="button"
                          className="declutter-fact__outfit"
                          title={outfit.name}
                          aria-label={`Open the outfit ${outfit.name}`}
                          onClick={() => onOpenOutfit(outfit.id)}
                        >
                          {outfit.name}
                        </button>
                      ) : <span className="declutter-fact__outfit" title={outfit.name}>{outfit.name}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </Fact>
            <Fact fact={owned} />
          </ul>
        </div>

        <div className="declutter-card__text">
          <h3 className="declutter-card__name">{current.name}</h3>
          <p className="declutter-card__reason">{current.reason}</p>
        </div>
      </div>

      {error && <p className="declutter-error" role="alert">{error}</p>}

      <div className="declutter-actions">
        <button
          type="button"
          className="primary-button declutter-actions__keep"
          disabled={disabled}
          aria-keyshortcuts="K"
          title="Keep (K)"
          onClick={() => decide("keep")}
        >
          <Check size={16} weight="bold" aria-hidden="true" /> {pending === "keep" ? "Keeping…" : "Keep it"}
        </button>
        <div className="declutter-actions__row">
          <button type="button" className="secondary-button" disabled={disabled} aria-keyshortcuts="S" title="Sell (S)" onClick={() => decide("sell")}>
            <Tag size={15} weight="regular" aria-hidden="true" /> Sell
          </button>
          <button type="button" className="secondary-button" disabled={disabled} aria-keyshortcuts="D" title="Donate (D)" onClick={() => decide("donate")}>
            <HandHeart size={15} weight="regular" aria-hidden="true" /> Donate
          </button>
        </div>
        <button type="button" className="declutter-later" disabled={disabled} aria-keyshortcuts="L" title="Decide later (L)" onClick={() => decide("later")}>
          Decide later
        </button>
        <p className="declutter-shortcuts" aria-hidden="true">
          <span><kbd>K</kbd> keep</span>
          <span><kbd>S</kbd> sell</span>
          <span><kbd>D</kbd> donate</span>
          <span><kbd>L</kbd> later</span>
        </p>
      </div>

      <p className="declutter-live" aria-live="polite">{announcement}</p>
    </div>
  );
}

function Pile({ title, empty, items, onRestore }) {
  const [copied, setCopied] = useState(null);

  const copy = async (item) => {
    try {
      await navigator.clipboard.writeText(listingText(item));
      setCopied(item.id);
      setTimeout(() => setCopied((id) => (id === item.id ? null : id)), 1600);
    } catch { /* clipboard blocked; the text is still visible on the card */ }
  };

  if (!items.length) return <div className="declutter-pile"><h3>{title}</h3><p className="declutter-note">{empty}</p></div>;

  return (
    <div className="declutter-pile">
      <div className="declutter-pile__head">
        <h3>{title} <span className="declutter-pile__count">{items.length}</span></h3>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `${title.toLowerCase().replace(/\s+/g, "-")}-pile.json`;
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export
        </button>
      </div>

      <ul className="declutter-pile__list">
        {items.map((item) => (
          <li key={item.id} className="declutter-pile__item">
            <PieceThumb item={item} />
            <div className="declutter-pile__text">
              <span className="declutter-pile__name">{item.name}</span>
              <span className="declutter-pile__meta">{GARMENT_PART_MAP[item.part]?.label}</span>
            </div>
            <button type="button" className="declutter-icon-btn" onClick={() => copy(item)} title="Copy listing text" aria-label={`Copy listing text for ${item.name}`}>
              {copied === item.id ? <Check size={15} weight="bold" /> : <Copy size={15} weight="regular" />}
            </button>
            <button type="button" className="declutter-icon-btn" onClick={() => onRestore(item.id)} title="Put back in wardrobe" aria-label={`Put ${item.name} back in the wardrobe`}>
              <ArrowCounterClockwise size={15} weight="regular" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The declutter session.
 *
 * Nothing here deletes anything. A piece leaves the wardrobe you dress from and
 * goes into a pile you can empty at your own pace, or put straight back. The
 * outfits it appears in keep it until they are next saved: they show as out of
 * date, and saving one drops the piece (the owner's call). Restoring the piece
 * brings it back only to outfits that weren't saved in the meantime.
 */
export function DeclutterPanel({ wear, itemsById, retiredItems, onSetStatus, onClose, onGoToOutfits, onOpenOutfit }) {
  const closeRef = useRef(null);
  // Escape, and focus landing on the close button — the same contract every
  // other panel signs. This one was rendering without it.
  useViewerKeyboard(onClose, closeRef);

  const [tab, setTab] = useState("review");
  // The review session outlives a look at the piles: which pieces were put off
  // and which were decided on here. Closing the panel forgets it, by design.
  const [laterIds, setLaterIds] = useState([]);
  const [decidedIds, setDecidedIds] = useState(() => new Set());
  const session = useMemo(() => ({ laterIds, setLaterIds, decidedIds, setDecidedIds }), [laterIds, decidedIds]);
  const [savingKeep, setSavingKeep] = useState(false);
  const browserState = useBrowserState();
  const kept = useMemo(() => new Set(browserState.state?.declutterKeptIds || []), [browserState.state?.declutterKeptIds]);

  // Resolves false (or throws) when the decision was not saved; the deck says
  // so beside the buttons and keeps the piece on screen.
  const decide = useCallback(async (id, decision) => {
    if (decision === "keep") {
      // A kept piece is a judgement the user already made; asking again next
      // session would be the app forgetting, not being thorough.
      if (!browserState.ready) return false;
      setSavingKeep(true);
      try {
        await updateBrowserSet("declutterKeptIds", id, true);
        return true;
      } finally {
        setSavingKeep(false);
      }
    }
    return onSetStatus(id, decision);
  }, [browserState.ready, onSetStatus]);

  const candidates = useMemo(
    () => (wear?.candidates || []).filter((entry) => !kept.has(entry.id)),
    [wear, kept],
  );

  const sell = retiredItems.filter((item) => item.status === "sell");
  const donate = retiredItems.filter((item) => item.status === "donate");
  const hasPiles = sell.length + donate.length > 0;

  return (
    <ViewerPanel
      title="Declutter"
      ariaLabel="Declutter your wardrobe"
      onClose={onClose}
      closeRef={closeRef}
      entryClassName="declutter-entry"
    >
      <div className="declutter-body">
        {browserState.error?.message && <p className="declutter-note" role="alert">{browserState.error.message}</p>}
        {!browserState.ready && !browserState.error && <p className="declutter-note">Syncing your saved decisions…</p>}
        {!wear && <p className="declutter-note">Loading…</p>}

        {wear && (hasPiles || wear.unlocked) && (
          <div className="declutter-tabs" role="tablist" aria-label="Declutter sections">
            <button type="button" role="tab" aria-selected={tab === "review"} className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}>
              Review
            </button>
            <button type="button" role="tab" aria-selected={tab === "piles"} className={tab === "piles" ? "active" : ""} onClick={() => setTab("piles")}>
              Piles {hasPiles && <span className="declutter-pile__count">{sell.length + donate.length}</span>}
            </button>
          </div>
        )}

        {!wear ? null : tab === "review" ? (
          wear.unlocked
            ? (
              <TriageDeck
                candidates={candidates}
                itemsById={itemsById}
                byItem={wear.byItem}
                session={session}
                onDecide={decide}
                onOpenOutfit={onOpenOutfit}
                busy={savingKeep || !browserState.ready}
                hasPiles={hasPiles}
                onShowPiles={() => setTab("piles")}
              />
            )
            : <LockedState wear={wear} itemsById={itemsById} onGoToOutfits={onGoToOutfits} />
        ) : (
          <div className="declutter-piles">
            <Pile title="To sell" empty="Nothing here yet." items={sell} onRestore={(id) => onSetStatus(id, "active")} />
            <Pile title="To give away" empty="Nothing here yet." items={donate} onRestore={(id) => onSetStatus(id, "active")} />
          </div>
        )}
      </div>
    </ViewerPanel>
  );
}
