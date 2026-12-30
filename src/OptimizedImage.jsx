import { forwardRef, useCallback, useState } from "react";
import { useArchiveGeneration } from "./browser-state.js";
import { archiveImageSource } from "./archive-image-source.js";

export { archiveImageSource } from "./archive-image-source.js";

// PROTOTYPE (not to be merged): thumbnails for the small boxes of known size.
const WIDTHS = [96, 144, 216, 320, 480, 720, 1080];
const thumbnails = (src, sizes) => (/^\/api\/import\/library\/[^?]+\?/.test(src || "") && !sizes.includes("100vw") ? {
  srcSet: `${WIDTHS.map((w) => `${src}&w=${w} ${w}w`).join(", ")}, ${src} 1254w`,
  // Chrome picks with the geometric mean of two candidates: ask for a little more.
  sizes: sizes.split(/,\s*/).map((part) => part.replace(/^(\([^)]*\) )?(.*)$/, "$1calc(($2) * 1.23)")).join(", "),
} : { sizes });

export const OptimizedImage = forwardRef(function OptimizedImage({
  src,
  alt = "",
  sizes = "100vw",
  priority = false,
  loading,
  decoding,
  onLoad,
  ...props
}, ref) {
  const generationSource = archiveImageSource(src, useArchiveGeneration());

  // Large photos (modeled shots are ~1264x848) stream in top-down. Without a
  // loaded flag the card sits half-painted for seconds and reads as broken;
  // `data-loaded` lets the stylesheet hold a placeholder until it lands.
  const [loaded, setLoaded] = useState(false);

  const handleLoad = useCallback((event) => {
    setLoaded(true);
    onLoad?.(event);
  }, [onLoad]);

  // An image restored from cache can be complete before React attaches onLoad.
  const markIfCached = useCallback((node) => {
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
    if (node?.complete && node.naturalWidth) setLoaded(true);
  }, [ref]);

  return (
    <img
      ref={markIfCached}
      src={generationSource}
      alt={alt}
      {...thumbnails(generationSource, sizes)}
      loading={loading || (priority ? "eager" : "lazy")}
      decoding={decoding || "async"}
      data-loaded={loaded || undefined}
      onLoad={handleLoad}
      {...props}
    />
  );
});
