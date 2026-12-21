import { useEffect, useRef, useState } from "react";
import { ImageBroken, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { readWhiteBalancePreference, writeWhiteBalancePreference } from "./white-balance.js";

function PhotoThumbnail({ file, onRemove }) {
  const [url, setUrl] = useState(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    setBroken(false);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <li className="relative aspect-[3/4] overflow-hidden rounded-md bg-muted">
      {/* A format the browser cannot draw may still be one the server can read. */}
      {broken
        ? <span className="grid size-full place-items-center p-2 text-center text-xs break-all text-muted-foreground"><ImageBroken size={22} aria-hidden="true" />{file.name}</span>
        : url && <img className="size-full object-cover" src={url} alt={file.name} onError={() => setBroken(true)} />}
      {onRemove && (
        <Button type="button" variant="secondary" size="icon-xs" className="absolute top-1.5 right-1.5" onClick={onRemove} aria-label={`Remove ${file.name}`}>
          <X />
        </Button>
      )}
    </li>
  );
}

/**
 * The step between picking photos and sending them to the AI: what is about to
 * be imported, and whether to correct the colors against a sheet of white paper
 * held in the frame. One choice for the whole batch, remembered by this browser.
 */
export function ImportConfirmDialog({ open, files, onRemove, onCancel, onConfirm, onClosed }) {
  // Without it focus lands on the first photo's remove button, and Enter drops the photo.
  const importRef = useRef(null);
  const [whiteBalance, setWhiteBalance] = useState(readWhiteBalancePreference);
  const chooseWhiteBalance = (next) => { setWhiteBalance(next); writeWhiteBalancePreference(next); };
  const count = files.length === 1 ? "photo" : `${files.length} photos`;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }} onOpenChangeComplete={(next) => { if (!next) onClosed(); }}>
      <DialogContent initialFocus={importRef} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import {count}</DialogTitle>
          <DialogDescription>We’ll look for each clothing item and hold everything for your approval.</DialogDescription>
        </DialogHeader>
        <ul className="grid max-h-[40dvh] grid-cols-3 gap-2 overflow-y-auto" aria-label="Photos to import">
          {files.map((file, index) => (
            <PhotoThumbnail key={`${index}:${file.name}:${file.lastModified}`} file={file} onRemove={files.length > 1 ? () => onRemove(file) : null} />
          ))}
        </ul>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="import-white-balance">Balance colors with a white sheet</FieldLabel>
            <FieldDescription>Turn this on if you’re holding a sheet of white paper in the {files.length === 1 ? "photo" : "photos"}, flat and in the same light as the clothes.</FieldDescription>
          </FieldContent>
          <Switch id="import-white-balance" checked={whiteBalance} onCheckedChange={chooseWhiteBalance} />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button ref={importRef} type="button" onClick={() => onConfirm({ whiteBalance })}>Import {count}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
