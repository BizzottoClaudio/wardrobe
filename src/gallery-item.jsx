import { memo, useEffect, useMemo, useRef, useState } from "react";
import { OptimizedImage } from "./OptimizedImage.jsx";
import { TYPE_MAP } from "./categories.js";
import { galleryVariantIndex, galleryVariantPhotos, isPeekGesture } from "./gallery-variants.js";

// Memoised. Opening or closing a sheet is an App render, and without this every
// card in the grid re-rendered with it — ~300 of them, in the same frames the
// sheet's exit spring and the page's scale-back were trying to animate. Both call
// sites pass a stable onOpen, so only the cards whose `selected` flipped render.
export const GalleryItem = memo(function GalleryItem({ item, index, selected, onOpen, outfitCount = 0 }) {
  const peek = useRef(null);
  // Set the moment a drag clears PEEK_SLOP, read by the click that follows it.
  // A ref rather than state: the click handler needs the value synchronously in
  // the same gesture, and re-rendering on it would fight the image cross-fade.
  const peeked = useRef(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const variantPhotos = useMemo(() => galleryVariantPhotos(item), [item]);
  // One photo is not a carousel: no dots, no gesture, no aria position.
  const canPeek = variantPhotos.length > 1;
  const type = TYPE_MAP[item.part]?.singular || "wardrobe item";
  // A piece in four looks is a different piece from one in none, and the grid
  // used to render them identically. The count rides the type line rather than
  // becoming a badge: the card's whole premise is a clean cutout on cream, and
  // this is the first mark the grid would carry. Zero says nothing — a piece in
  // no outfits is normal, especially early.
  const outfitLabel = outfitCount ? `in ${outfitCount} ${outfitCount === 1 ? "look" : "looks"}` : "";

  useEffect(() => {
    setActivePhotoIndex(0);
    peek.current = null;
    peeked.current = false;
  }, [variantPhotos]);

  // A mouse peeks on hover; a finger peeks by dragging. The shipped version
  // returned early on anything but a mouse, which left the whole feature
  // nonexistent on phones — the shape this app is mostly used in.
  const armHoverPeek = (event) => {
    if (!canPeek || event.pointerType !== "mouse") return;
    peek.current = { bounds: event.currentTarget.getBoundingClientRect(), clientX: event.clientX, dragging: false };
  };

  const armDragPeek = (event) => {
    if (!canPeek || event.pointerType === "mouse") return;
    peeked.current = false;
    peek.current = {
      bounds: event.currentTarget.getBoundingClientRect(),
      clientX: event.clientX,
      originX: event.clientX,
      dragging: true,
    };
    // Capture, so a finger that slides past the card's edge keeps steering it
    // instead of silently dropping the gesture mid-swipe.
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const movePeek = (event) => {
    const current = peek.current;
    if (!current || current.clientX === event.clientX) return;
    if (current.dragging && isPeekGesture(current.originX, event.clientX)) peeked.current = true;
    current.clientX = event.clientX;
    setActivePhotoIndex(galleryVariantIndex(event.clientX, current.bounds, variantPhotos.length));
  };

  // A mouse leaving means the peek is over, so the card returns to its default
  // presentation. A finger lifting does not: the swipe was deliberate, and
  // snapping back would read as the gesture having failed. What it swiped to is
  // what the tap then opens.
  const endPeek = (event) => {
    const current = peek.current;
    if (!current) return;
    if (current.dragging) {
      peek.current = null;
      return;
    }
    if (event?.pointerType === "mouse" || !event) {
      peek.current = null;
      setActivePhotoIndex(0);
    }
  };

  const stepPeek = (event) => {
    if (!canPeek) return;
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    setActivePhotoIndex((current) => Math.max(0, Math.min(variantPhotos.length - 1, current + delta)));
  };

  const activeVariantId = variantPhotos[activePhotoIndex]?.variantId;
  const peekPosition = canPeek ? ` — showing ${activePhotoIndex + 1} of ${variantPhotos.length} ways to wear it` : "";

  return (
    <button
      className={`gallery-item${selected ? " selected" : ""}`}
      type="button"
      onClick={(event) => {
        // The release of a swipe is not a tap. Without this, every peek on a
        // phone would also open the sheet.
        if (peeked.current) {
          peeked.current = false;
          return;
        }
        // Open on what the card is actually showing, so a peeked variant is the
        // one the sheet lands on rather than snapping back to the default.
        onOpen(item.id, event.currentTarget, activeVariantId);
      }}
      onKeyDown={stepPeek}
      aria-label={`View ${item.name || type}${outfitLabel ? ` — ${outfitLabel}` : ""}${peekPosition}`}
      aria-pressed={selected}
      data-part={item.part}
      // Stagger is capped: past the first screenful the delay would only ever
      // fire off-screen, so it just adds latency to scrolling into view.
      style={{ "--stagger-index": Math.min(index, 11) }}
      data-testid={`wardrobe-item-${item.id}`}
    >
      <span
        className="gallery-item__art"
        // Only the art takes the gesture. The label below stays an ordinary tap
        // target, and `touch-action: pan-y` in CSS keeps the page scrollable
        // vertically through the card.
        data-peekable={canPeek ? "" : undefined}
        onPointerEnter={armHoverPeek}
        onPointerDown={armDragPeek}
        onPointerMove={movePeek}
        onPointerUp={endPeek}
        onPointerLeave={endPeek}
        onPointerCancel={endPeek}
      >
        <span className="gallery-item__variant-stack" aria-hidden="true">
          {variantPhotos.map((photo, photoIndex) => (
            <OptimizedImage
              key={photo.variantId}
              className={`gallery-item__variant-image${photoIndex === activePhotoIndex ? " is-active" : ""}`}
              src={photo.image}
              alt=""
              sizes="(max-width: 520px) calc(50vw - 16px), (max-width: 860px) calc(33vw - 18px), 220px"
              breakpoints={[120, 180, 240, 320, 480]}
            />
          ))}
        </span>
      </span>
      {/* The dots are what make the gesture discoverable, and they carry the
          count the type line used to spell out in words. */}
      {canPeek && (
        <span className="gallery-item__peek-dots" aria-hidden="true">
          {variantPhotos.map((photo, photoIndex) => (
            <span key={photo.variantId} className={`gallery-item__peek-dot${photoIndex === activePhotoIndex ? " is-active" : ""}`} />
          ))}
        </span>
      )}
      <span className="gallery-item__label">
        <span className="gallery-item__name">{item.name || type}</span>
        <span className="gallery-item__type">
          {type}
          {outfitLabel && <span className="gallery-item__outfits"> · {outfitLabel}</span>}
        </span>
      </span>
    </button>
  );
});
