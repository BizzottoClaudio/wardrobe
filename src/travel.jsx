import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, DotsThree, Info, PencilSimple, Plus, Suitcase, Trash } from "@phosphor-icons/react";
import { cn } from "cn";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EditableTitle } from "./components/EditableTitle.jsx";
import { PageShell } from "./components/PageShell.jsx";
import { PageActions } from "./components/page-actions.jsx";
import { PageStatus } from "./components/PageStatus.jsx";
import { PiecePicker } from "./components/PiecePicker.jsx";
import { useIsPhone } from "./hooks/useIsPhone.js";
import { OptimizedImage } from "./OptimizedImage.jsx";
import { suitcaseStoreFor } from "./suitcase-store.js";
import { SUITCASE_MAX_PIECES, SUITCASE_TITLE_LIMIT, groupByCategory, resolveSuitcase, suitcaseDiff } from "../shared/suitcases.mjs";
import { variantImage } from "../shared/wardrobe-model.mjs";

const OPEN_KEY = "wardrobe:suitcase";
const STATUS_LABEL = { sell: "To sell", donate: "To give away", archived: "Archived" };
const FILTERS = [
  { id: "all", label: "All", matches: () => true },
  { id: "todo", label: "To pack", matches: (piece) => !piece.packed, empty: "Everything is packed." },
  { id: "packed", label: "Packed", matches: (piece) => piece.packed, empty: "Nothing is packed yet." },
];

/** The suitcase left open in this browser tab, if it belongs to this archive. */
function storedOpenId(archiveGeneration) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(OPEN_KEY));
    return stored?.archiveGeneration === archiveGeneration && typeof stored.id === "string" ? stored.id : null;
  } catch { return null; }
}

/**
 * Which suitcase is open. It survives a reload (sessionStorage) and has its own
 * history entry, so the phone's back gesture returns to the list instead of
 * leaving the app. With a panel open over the suitcase, back closes the panel.
 */
function useOpenSuitcase(archiveGeneration) {
  const [openId, setOpenId] = useState(() => storedOpenId(archiveGeneration));
  const leaving = useRef(false);

  useEffect(() => {
    try {
      if (openId) sessionStorage.setItem(OPEN_KEY, JSON.stringify({ archiveGeneration, id: openId }));
      else sessionStorage.removeItem(OPEN_KEY);
    } catch { /* private mode: the suitcase is just not remembered */ }
    if (openId && window.history.state?.suitcase !== openId) window.history.pushState({ suitcase: openId }, "");
  }, [archiveGeneration, openId]);

  useEffect(() => {
    const onPopState = (event) => {
      const next = event.state?.suitcase ?? null;
      if (!leaving.current && openId && next !== openId && document.body.classList.contains("viewer-open")) {
        window.history.pushState({ suitcase: openId }, "");
        // What Escape does there, unsaved changes included.
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        return;
      }
      leaving.current = false;
      setOpenId(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [openId]);

  const close = useCallback(() => {
    if (leaving.current) return;
    if (window.history.state?.suitcase) {
      leaving.current = true;
      window.history.back();
    } else setOpenId(null);
  }, []);

  return [openId, setOpenId, close];
}

/**
 * Travel: suitcases with a title and the wardrobe pieces to take, each ticked
 * off as it goes into the bag. A list, not a planner (docs/travel-suitcases-plan.md).
 *
 * Props
 * ─────
 * items, retiredItems  – Active pieces, and the ones set aside: those still exist, so they stay in a suitcase.
 * archiveGeneration    – Suitcases belong to one archive.
 * onOpenItem           – (id, element) => opens the app's item sheet.
 * onReloadItems        – () => promise; reads the wardrobe again.
 */
export function Travel({ items, retiredItems, archiveGeneration, onOpenItem, onReloadItems }) {
  const store = suitcaseStoreFor(archiveGeneration);
  const { suitcases, loadError } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [openId, setOpenId, closeSuitcase] = useOpenSuitcase(archiveGeneration);
  const [creating, setCreating] = useState(false);
  // Ids still unknown after reading the wardrobe again: really deleted. Any
  // other unknown piece may just have been imported on another device.
  const [deletedIds, setDeletedIds] = useState(() => new Set());

  // Another device may have changed the list meanwhile.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== "hidden") void store.refresh(); };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [store]);

  const itemsById = useMemo(() => new Map([...items, ...retiredItems].map((item) => [item.id, item])), [items, retiredItems]);
  const resolved = useMemo(
    () => (suitcases || []).map((suitcase) => ({ suitcase, ...resolveSuitcase(suitcase, itemsById) })),
    [suitcases, itemsById],
  );

  const unverified = JSON.stringify([...new Set(resolved.flatMap((entry) => entry.missing))].filter((id) => !deletedIds.has(id)).sort());
  useEffect(() => {
    const ids = JSON.parse(unverified);
    if (!ids.length) return undefined;
    let cancelled = false;
    onReloadItems()
      .then(() => { if (!cancelled) setDeletedIds((current) => new Set([...current, ...ids])); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [unverified, onReloadItems]);

  const open = resolved.find((entry) => entry.suitcase.id === openId);
  // Deleted here or on another device.
  const openIsGone = Boolean(openId && suitcases && !open);
  useEffect(() => { if (openIsGone) closeSuitcase(); }, [openIsGone, closeSuitcase]);

  if (!suitcases) {
    return <main className="gallery-pane"><PageStatus loading={!loadError} error={loadError} noun="suitcases" /></main>;
  }

  if (open) {
    return (
      <SuitcaseView
        key={open.suitcase.id}
        store={store}
        suitcase={open.suitcase}
        pieces={open.pieces}
        packed={open.packed}
        deleted={open.missing.filter((id) => deletedIds.has(id))}
        items={items}
        onOpenItem={onOpenItem}
        onBack={closeSuitcase}
      />
    );
  }

  const newButton = <Button onClick={() => setCreating(true)}><Plus aria-hidden="true" weight="bold" />New suitcase</Button>;
  return (
    <PageShell count={suitcases.length} noun="suitcase">
      {/* N1: New suitcase is the page's primary, in the page header (the empty state keeps its own,
          so the header leaves it out then); on a phone it is the bottom bar's + on both (N2). */}
      <PageActions count={suitcases.length} countInTitle={false} primary={{ id: "new-suitcase", label: "New suitcase", icon: Plus, haspopup: "dialog", inHeader: suitcases.length > 0, onActivate: () => setCreating(true) }} />
      {suitcases.length ? (
        <ul data-slot="suitcase-list" className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-5 px-(--page-x) pt-8 pb-24 phone:pt-5 phone:pb-[calc(var(--nav-inset)+1.5rem)]">
          {resolved.map((entry) => (
            <li key={entry.suitcase.id}>
              <SuitcaseCard title={entry.suitcase.title} pieces={entry.pieces} packed={entry.packed} onOpen={() => setOpenId(entry.suitcase.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty className="mx-(--page-x) w-auto phone:px-4">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Suitcase aria-hidden="true" /></EmptyMedia>
            <EmptyTitle>No suitcases yet</EmptyTitle>
            <EmptyDescription>Plan what you take on a trip.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      )}
      <NewSuitcaseDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={async (title) => {
          const suitcase = await store.create(title);
          setCreating(false);
          setOpenId(suitcase.id);
        }}
      />
    </PageShell>
  );
}

function PackedProgress({ packed, total }) {
  return (
    <div className="grid gap-2">
      <p data-slot="suitcase-count" className="m-0 text-sm text-muted-foreground tabular-nums">
        {total ? `${packed} / ${total} packed` : "No pieces yet"}
      </p>
      {total > 0 && <Progress value={packed} max={total} aria-label="Packed pieces" />}
    </div>
  );
}

function Thumbnail({ item, className, sizes }) {
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-md bg-muted", className)}>
      <OptimizedImage data-slot="suitcase-thumbnail" className="size-full object-contain p-1.5" src={variantImage(item)} alt="" sizes={sizes} />
    </span>
  );
}

function SuitcaseCard({ title, pieces, packed, onOpen }) {
  return (
    <Card size="sm" className="relative h-full transition-shadow duration-(--dur-pop) hover:shadow-md">
      <CardContent className="grid gap-4">
        {/* The button's ::after covers the card, so all of it opens the suitcase. */}
        <button
          type="button"
          data-slot="suitcase-open"
          className="cursor-pointer text-left text-lg leading-snug font-semibold text-foreground outline-none wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          onClick={onOpen}
        >
          {title}
        </button>
        {pieces.length > 0 && (
          <div className="grid grid-cols-4 gap-2">
            {pieces.slice(0, 4).map(({ item }) => <Thumbnail key={item.id} item={item} className="aspect-square" sizes="80px" />)}
          </div>
        )}
        <PackedProgress packed={packed} total={pieces.length} />
      </CardContent>
    </Card>
  );
}

function NewSuitcaseDialog({ open, onOpenChange, onCreate }) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const change = (next) => {
    if (saving) return;
    if (next) { setTitle(""); setError(""); }
    onOpenChange(next);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (saving || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      await onCreate(title.trim());
      setTitle("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <form className="grid gap-6" onSubmit={submit}>
          <DialogHeader><DialogTitle>New suitcase</DialogTitle></DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="suitcase-title">Where are you going?</Label>
            <Input id="suitcase-title" value={title} maxLength={SUITCASE_TITLE_LIMIT} onChange={(event) => setTitle(event.target.value)} placeholder="Lisbon, January" autoComplete="off" enterKeyHint="done" />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => change(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || !title.trim()} aria-busy={saving || undefined}>Create suitcase</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const goneMessage = (count) => count === 1 ? "1 piece is no longer in your wardrobe" : `${count} pieces are no longer in your wardrobe`;

export function SuitcaseView({ store, suitcase, pieces, packed, deleted, items, onOpenItem, onBack }) {
  const { id, title } = suitcase;
  // `shown` is what matched when the filter was chosen: a piece ticked since
  // then stays where it is, so a mis-tap is undone in place.
  const [filter, setFilter] = useState({ id: "all", shown: null });
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Frozen when the picker opens: saving sends the difference from this.
  const [picking, setPicking] = useState(null);
  const backRef = useRef(null);
  // T2: on the phone the pieces are tiles with a big photo, two per row, so the
  // piece in your hand is found by its look; a desktop keeps the rows and headings.
  const isPhone = useIsPhone();

  useEffect(() => {
    window.scrollTo(0, 0);
    // The card that had the focus is gone. After a reload nothing had it.
    if (navigator.userActivation?.hasBeenActive !== false) backRef.current?.focus({ preventScroll: true });
  }, []);

  const active = FILTERS.find((entry) => entry.id === filter.id);
  const visible = pieces.filter((piece) => active.matches(piece) || filter.shown?.has(piece.item.id));
  const groups = groupByCategory(visible);
  const Piece = isPhone ? PieceTile : PieceRow;
  const renderPiece = (piece) => (
    <Piece
      key={piece.item.id}
      item={piece.item}
      packed={piece.packed}
      error={store.tickError(id, piece.item.id)}
      onToggle={(next) => store.setPacked(id, piece.item.id, next)}
      onOpen={() => onOpenItem(piece.item.id, null)}
    />
  );
  const chooseFilter = (filterId) => {
    const next = FILTERS.find((entry) => entry.id === filterId) || active;
    setFilter({ id: next.id, shown: new Set(pieces.filter(next.matches).map((piece) => piece.item.id)) });
  };

  const rename = (value) => {
    if (!value) return;
    setError("");
    store.rename(id, value).catch((requestError) => setError(requestError.message));
  };

  const openPicker = () => {
    const activeIds = new Set(items.map((item) => item.id));
    setPicking({
      start: pieces.map((piece) => piece.item.id),
      setAside: pieces.map((piece) => piece.item).filter((item) => !activeIds.has(item.id)),
      deleted,
    });
  };

  const deleteSuitcase = async () => {
    setDeleting(true);
    setError("");
    // On success this view is already gone with the suitcase.
    try { await store.remove(id); }
    catch (requestError) {
      setError(requestError.message);
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <main className="gallery-pane">
      <div className="grid gap-6 px-(--page-x) pt-8 pb-24 phone:gap-5 phone:pt-4 phone:pb-[calc(var(--nav-inset)+1.5rem)]">
        <header className="grid gap-4">
          <div className="flex items-center gap-2">
            <Button ref={backRef} variant="ghost" size="icon" className="-ml-2.5 phone:size-11" aria-label="Back to all suitcases" onClick={onBack}><ArrowLeft aria-hidden="true" className="size-5" /></Button>
            {/* As typed, not in the capitals of the item sheet's titles. */}
            <div className="min-w-0 flex-1 wrap-anywhere [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:normal-case [&_input]:text-xl [&_input]:font-semibold [&_input]:tracking-tight [&_input]:normal-case">
              <EditableTitle value={title} maxLength={SUITCASE_TITLE_LIMIT} ariaLabel="Suitcase title" onChange={rename} />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="phone:size-11" aria-label="Suitcase actions" />}><DotsThree aria-hidden="true" weight="bold" className="size-5" /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmingDelete(true)}><Trash aria-hidden="true" />Delete suitcase</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          {deleted.length > 0 && <Alert role="status"><AlertDescription>{goneMessage(deleted.length)}.</AlertDescription></Alert>}

          {pieces.length > 0 && (
            <>
              <PackedProgress packed={packed} total={pieces.length} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ToggleGroup spacing={0} aria-label="Show" value={[filter.id]} onValueChange={([next]) => chooseFilter(next)}>
                  {FILTERS.map((entry) => <ToggleGroupItem key={entry.id} value={entry.id} className="phone:group-data-[spacing=0]/toggle-group:h-10 phone:group-data-[spacing=0]/toggle-group:px-3">{entry.label}</ToggleGroupItem>)}
                </ToggleGroup>
                <Button variant="outline" className="phone:h-11 phone:gap-1.5 phone:px-4" onClick={openPicker}><PencilSimple aria-hidden="true" />Edit pieces</Button>
              </div>
            </>
          )}
        </header>

        {!pieces.length && (
          <Empty className="phone:px-4">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Suitcase aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>This suitcase is empty</EmptyTitle>
              <EmptyDescription>Pick everything you want to take, then tick each piece as you pack it.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent><Button onClick={openPicker}><Plus aria-hidden="true" weight="bold" />Add pieces</Button></EmptyContent>
          </Empty>
        )}
        {pieces.length > 0 && !visible.length && <PageStatus empty emptyMessage={active.empty} className="mx-0" />}

        {isPhone ? (
          // Tiles: one continuous grid, no headings, so a screen holds six pieces.
          // Still in category order, so pieces of a kind stay side by side.
          visible.length > 0 && (
            <ul data-slot="suitcase-pieces" data-layout="tiles" aria-label="Pieces" className="m-0 grid list-none grid-cols-2 gap-3 p-0">
              {groups.flatMap((group) => group.pieces).map(renderPiece)}
            </ul>
          )
        ) : groups.map((group) => (
          <section key={group.id} aria-labelledby={`suitcase-group-${group.id}`} className="grid gap-3">
            <h3 id={`suitcase-group-${group.id}`} data-slot="suitcase-group" className="text-sm font-semibold text-foreground">{group.label}</h3>
            <ul data-slot="suitcase-pieces" data-layout="rows" className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-3 p-0">
              {group.pieces.map(renderPiece)}
            </ul>
          </section>
        ))}
      </div>

      {picking && (
        <SuitcasePicker
          title={`Pieces for ${title}`}
          picking={picking}
          items={items}
          onSave={async (diff) => { await store.changePieces(id, diff); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}

      <AlertDialog open={confirmingDelete} onOpenChange={(next) => { if (!deleting) setConfirmingDelete(next); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="wrap-anywhere">Delete “{title}”?</AlertDialogTitle>
            <AlertDialogDescription>The list and its ticks are deleted. The pieces stay in your wardrobe.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={deleting} aria-busy={deleting || undefined} onClick={deleteSuitcase}>Delete suitcase</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function PieceRow({ item, packed, error, onToggle, onOpen }) {
  const name = item.name || "Untitled piece";
  return (
    <li className="flex flex-wrap items-center rounded-lg bg-card pr-1.5 shadow-xs">
      <label data-slot="suitcase-piece" className="flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 py-2 pl-3.5 select-none">
        <Checkbox className="size-6" checked={packed} onCheckedChange={onToggle} />
        <span className={cn("flex min-w-0 flex-1 items-center gap-3 transition-opacity duration-(--dur-pop)", packed && "opacity-55")}>
          <Thumbnail item={item} className="size-14" sizes="56px" />
          <span className="grid min-w-0 gap-1">
            <span className="line-clamp-2 text-sm font-medium text-foreground">{name}</span>
            {STATUS_LABEL[item.status] && <Badge variant="secondary">{STATUS_LABEL[item.status]}</Badge>}
          </span>
        </span>
      </label>
      <Button variant="ghost" size="icon" className="size-11 text-muted-foreground" aria-label={`Open ${name}`} onClick={onOpen}><Info aria-hidden="true" className="size-5" /></Button>
      {error && (
        <p role="alert" className="m-0 flex basis-full items-center gap-2 pr-2 pb-2 pl-3.5 text-xs text-destructive">
          <span className="min-w-0 flex-1">Not saved: {error.message}</span>
          <Button variant="destructive" size="sm" onClick={() => onToggle(error.packed)}>Retry</Button>
        </p>
      )}
    </li>
  );
}

/**
 * A piece on the phone: the whole tile puts it in the bag or takes it out, the
 * "i" in the corner opens its sheet. A checkbox to assistive tech, like the row,
 * and a native button, so Enter and Space both toggle it. Packed shows with a
 * tick and a pressed-in tile, not with colour alone.
 */
export function PieceTile({ item, packed, error, onToggle, onOpen }) {
  const name = item.name || "Untitled piece";
  const status = STATUS_LABEL[item.status];
  return (
    <li className="relative grid min-w-0 content-start gap-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={packed}
        data-slot="suitcase-tile"
        title={name}
        className={cn(
          "relative grid w-full min-w-0 cursor-pointer justify-items-center gap-2 rounded-xl bg-card px-3 pt-3.5 pb-3 text-center shadow-xs outline-none select-none [-webkit-tap-highlight-color:transparent]",
          "transition-[background-color,transform] duration-(--dur-press) ease-out active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100",
          "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          "aria-checked:bg-muted aria-checked:shadow-none aria-checked:inset-ring-2 aria-checked:inset-ring-primary",
          // Forced colours drop the shadows and rings: an edge for every tile, a thicker one when packed.
          "forced-colors:border forced-colors:border-[CanvasText] forced-colors:aria-checked:border-[3px] forced-colors:aria-checked:border-[Highlight]",
        )}
        onClick={() => onToggle(!packed)}
      >
        <span
          aria-hidden="true"
          data-slot="suitcase-tile-check"
          className={cn(
            "absolute top-2.5 left-2.5 grid size-6 place-items-center rounded-full forced-colors:border forced-colors:border-[CanvasText]",
            packed ? "bg-primary text-primary-foreground" : "bg-card inset-ring-[1.5px] inset-ring-foreground/30",
          )}
        >
          {packed && <Check weight="bold" className="size-3.5" />}
        </span>
        <Thumbnail item={item} className="h-28 w-full max-w-32 bg-transparent" sizes="128px" />
        <span className="grid w-full min-w-0 justify-items-center gap-1">
          <span data-slot="suitcase-tile-name" className={cn("block w-full truncate text-[13px] leading-snug font-semibold", packed ? "text-primary" : "text-foreground")}>{name}</span>
          {status && <Badge variant="secondary">{status}</Badge>}
        </span>
      </button>
      {/* A sibling laid over the corner: a button inside the tile's button is invalid. */}
      <Button variant="ghost" size="icon" className="absolute top-0 right-0 size-11 text-muted-foreground" aria-label={`Open ${name}`} onClick={onOpen}><Info aria-hidden="true" className="size-5" /></Button>
      {error && (
        <div role="alert" className="grid gap-1.5 text-xs text-destructive">
          <span className="wrap-anywhere">Not saved: {error.message}</span>
          <Button variant="destructive" size="sm" className="h-11 w-full" onClick={() => onToggle(error.packed)}>Retry</Button>
        </div>
      )}
    </li>
  );
}

function SuitcasePicker({ title, picking, items, onSave, onClose }) {
  const [error, setError] = useState("");
  const pickerItems = useMemo(() => {
    const activeIds = new Set(items.map((item) => item.id));
    return [...items, ...picking.setAside.filter((item) => !activeIds.has(item.id))];
  }, [items, picking]);
  const [initialSelection] = useState(() => picking.start.map((itemId) => ({ itemId })));

  const save = async (selected) => {
    setError("");
    try { await onSave(suitcaseDiff(picking.start, selected.map((piece) => piece.itemId), picking.deleted)); }
    catch (requestError) {
      setError(requestError.message);
      throw requestError;
    }
  };

  return (
    <PiecePicker
      title={title}
      items={pickerItems}
      initialSelection={initialSelection}
      confirmLabel="Save"
      minPieces={0}
      maxPieces={SUITCASE_MAX_PIECES}
      showVariants={false}
      notice={picking.deleted.length > 0 && <p className="piece-picker__notice">{goneMessage(picking.deleted.length)} and will be removed when you save.</p>}
      footer={error && <p className="status error outfit-error" role="alert">{error}</p>}
      onConfirm={save}
      onClose={onClose}
    />
  );
}
