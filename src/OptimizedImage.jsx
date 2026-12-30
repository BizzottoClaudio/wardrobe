import { forwardRef, useCallback, useState } from "react";
import { useBrowserState } from "./browser-state.js";
import { archiveImageSource } from "./archive-image-source.js";

export { archiveImageSource } from "./archive-image-source.js";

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
  const { state: browserState } = useBrowserState();
  const generationSource = archiveImageSource(src, browserState?.archiveGeneration);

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
      sizes={sizes}
      loading={loading || (priority ? "eager" : "lazy")}
      decoding={decoding || "async"}
      data-loaded={loaded || undefined}
      onLoad={handleLoad}
      {...props}
    />
  );
});
