import { useEffect, useRef, useState } from "react";
import { CaretDown, CoatHanger, Dress, Handbag, Hoodie, Pants, Plus, ShirtFolded, Sneaker, Sock, TShirt, X } from "@phosphor-icons/react";
import { WARDROBE_TYPES as TYPES, TYPE_MAP } from "../categories.js";
import { colorName, normalizeHex } from "../../shared/colors.mjs";
import { DEFAULT_ITEM_COLOR } from "../item-sheet.js";

// A drawing for each category, so the tile reads before its word does. Anything
// the vocabulary grows later falls back to the hanger.
const CATEGORY_ICON = {
  upperbody: TShirt,
  bodysuit: ShirtFolded,
  wholebody_up: Hoodie,
  dress: Dress,
  skirt: Dress,
  lowerbody: Pants,
  shorts: Pants,
  accessories_up: Handbag,
  shoes: Sneaker,
  socks: Sock,
};

/** The name a colour shows, or what to say when the hex cannot be named. */
const shownName = (hex) => colorName(hex, { capitalize: true }) || "Unnamed color";

/**
 * Category: a big tile over a real select, so a phone opens its native picker, the
 * best category chooser the platform has, and a keyboard gets a plain select.
 */
export function CategoryTile({ value, onChange }) {
  const Icon = CATEGORY_ICON[value] || CoatHanger;
  const label = TYPE_MAP[value]?.label || "Choose";
  return (
    <div className="detail-tile detail-tile--select">
      <span className="detail-tile__art" aria-hidden="true"><Icon size={22} /></span>
      <span className="detail-tile__text" aria-hidden="true">
        <span className="detail-tile__label">Category</span>
        <span className="detail-tile__value">{label}</span>
      </span>
      <CaretDown className="detail-tile__caret" size={13} weight="bold" aria-hidden="true" />
      <select
        className="detail-tile__select"
        aria-label="Category"
        value={value || ""}
        onChange={(event) => onChange(event.target.value)}
      >
        {!TYPE_MAP[value] && <option value="" disabled>Choose a category</option>}
        {TYPES.slice(1).map((type) => <option value={type.id} key={type.id}>{type.label}</option>)}
      </select>
    </div>
  );
}

/**
 * Colour: the garment's real colour and its name. The hex is a detail of the
 * editor the tile opens, not something to read at a glance.
 */
export function ColorTile({ color, secondaryColor, expanded, onToggle, controls }) {
  const primary = normalizeHex(color) || DEFAULT_ITEM_COLOR;
  const secondary = normalizeHex(secondaryColor);
  const name = colorName([primary, secondary], { capitalize: true }) || "Unnamed color";
  return (
    <button
      type="button"
      className="detail-tile"
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onToggle}
    >
      <span
        className="detail-tile__art detail-tile__swatch"
        aria-hidden="true"
        style={{ background: secondary ? `linear-gradient(135deg, ${primary} 0 50%, ${secondary} 50% 100%)` : primary }}
      />
      <span className="detail-tile__text">
        <span className="detail-tile__label">{secondary ? "Colors" : "Color"}</span>
        <span className="detail-tile__value">{name}</span>
      </span>
    </button>
  );
}

/**
 * Every tag in view, each with its ✕, and "Add a tag" at the end that turns into
 * a field in the same place. Enter adds and keeps the field open for the next one;
 * Escape or leaving an empty field closes it.
 */
export function TagList({ tags, onChange }) {
  const [adding, setAdding] = useState(false);
  const [input, setInput] = useState("");
  const addRef = useRef(null);
  const inputRef = useRef(null);
  const returnFocus = useRef(false);
  // Set while the field closes on purpose, so the blur its removal may fire does
  // not add what Escape meant to throw away.
  const closing = useRef(false);

  useEffect(() => {
    closing.current = false;
    if (adding) inputRef.current?.focus();
    else if (returnFocus.current) addRef.current?.focus();
    returnFocus.current = false;
  }, [adding]);

  const commit = () => {
    const next = input.trim().replace(/^#/, "").trim();
    setInput("");
    if (!next || tags.some((tag) => tag.toLowerCase() === next.toLowerCase())) return;
    onChange([...tags, next]);
  };
  const close = (focusAdd) => {
    closing.current = true;
    returnFocus.current = focusAdd;
    setInput("");
    setAdding(false);
  };
  const remove = (tag) => {
    onChange(tags.filter((existing) => existing !== tag));
    // The ✕ that had focus is gone: land on the next thing that stays.
    addRef.current?.focus();
  };

  return (
    <ul className="detail-tag-list" aria-label="Tags">
      {tags.map((tag) => (
        <li className="editable-tag" key={tag}>
          <span className="detail-tag-list__name">{tag}</span>
          <button type="button" className="icon-button" onClick={() => remove(tag)} aria-label={`Remove tag ${tag}`}>
            <X size={12} aria-hidden="true" />
          </button>
        </li>
      ))}
      <li className="detail-tag-list__end">
        {adding ? (
          <input
            ref={inputRef}
            className="detail-tag-input"
            value={input}
            maxLength={60}
            placeholder="New tag"
            aria-label="New tag"
            enterKeyHint="done"
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                if (input.trim()) commit();
                else close(true);
              } else if (event.key === "Escape") {
                // Escape closes the field, not the whole panel behind it.
                event.preventDefault();
                event.stopPropagation();
                close(true);
              }
            }}
            onBlur={() => {
              if (closing.current) return;
              commit();
              close(false);
            }}
          />
        ) : (
          <button ref={addRef} type="button" className="detail-tag-add" onClick={() => setAdding(true)}>
            <Plus size={12} aria-hidden="true" />
            {tags.length ? "Add a tag" : "Add a tag, like knit or cozy"}
          </button>
        )}
      </li>
    </ul>
  );
}

export function ColorControl({ label, field, value, palette, onChange, sampling, setSampling, optional = false, onClear, onAdd }) {
  if (optional && !value) {
    return (
      <div className="color-slot empty-color-slot">
        <div className="color-slot-heading">
          <span>{label}</span>
          <small>Optional</small>
        </div>
        <p>No distinct secondary color detected.</p>
        <button className="add-secondary-button" type="button" onClick={onAdd}>Add secondary color</button>
      </div>
    );
  }

  const hex = normalizeHex(value);
  return (
    <div className="color-slot">
      <div className="color-slot-heading">
        <span>{label}</span>
        {optional && <button type="button" onClick={onClear}>Remove</button>}
      </div>
      <label className="selected-color-control">
        <input
          type="color"
          value={hex || "#9a9286"}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`Choose ${label.toLowerCase()}`}
        />
        {/* Opening the colour is where its code shows, next to its name. */}
        <span className="selected-color-copy">
          <small>Selected</small>
          <strong>{hex ? shownName(hex) : "Custom"}</strong>
          {hex && <span className="detail-hex">{hex}</span>}
        </span>
      </label>
      <div className="suggestion-heading">
        <span>Image suggestions</span>
        <small>Click to apply</small>
      </div>
      <div className="palette" aria-label={`${label} suggestions from image`}>
        {palette.map((color) => {
          const active = hex === normalizeHex(color);
          const described = `${shownName(color)} (${color})`;
          return (
            <button
              type="button"
              key={color}
              className={active ? "active" : ""}
              aria-pressed={active}
              style={{ backgroundColor: color }}
              onClick={() => onChange(color)}
              aria-label={`Use ${described} as ${label.toLowerCase()}`}
              title={described}
            />
          );
        })}
      </div>
      <button
        className={`sample-button${sampling === field ? " active" : ""}`}
        aria-pressed={sampling === field}
        type="button"
        onClick={() => setSampling((current) => current === field ? null : field)}
      >
        {sampling === field ? "Cancel picking" : `Pick ${label.toLowerCase()} from image`}
      </button>
    </div>
  );
}

/**
 * The garment's facts as two big tiles, category and colour, with every tag
 * underneath (C3 · B). Self-contained: it reads and writes the draft and owns
 * nothing else, so the panel around it can place it wherever its layout wants.
 */
export function ItemDetails({ draft, setDraft, palette, sampling, setSampling, sampleStatus }) {
  const [colorsOpen, setColorsOpen] = useState(false);
  // Sampling happens on the photo, so the editor it started from has to stay
  // open to show what was picked.
  const open = colorsOpen || Boolean(sampling);
  const suggestedSecondary = palette.find((color) => color.toLowerCase() !== draft.color?.toLowerCase()) || DEFAULT_ITEM_COLOR;

  return (
    <section className="detail-tiles" aria-label="Details">
      <div className="detail-tiles__row">
        <CategoryTile value={draft.part} onChange={(part) => setDraft((current) => ({ ...current, part }))} />
        <ColorTile
          color={draft.color}
          secondaryColor={draft.secondaryColor}
          expanded={open}
          controls="item-colors-editor"
          onToggle={() => {
            if (sampling) setSampling(null);
            setColorsOpen(!open);
          }}
        />
      </div>

      {open && (
        <div id="item-colors-editor" className="detail-tiles__editor">
          <div className="colors-editor">
            <ColorControl
              label="Primary color"
              field="primary"
              value={draft.color}
              palette={palette}
              onChange={(color) => setDraft((current) => ({ ...current, color }))}
              sampling={sampling}
              setSampling={setSampling}
            />
            <ColorControl
              label="Secondary color"
              field="secondary"
              value={draft.secondaryColor}
              palette={palette}
              onChange={(secondaryColor) => setDraft((current) => ({ ...current, secondaryColor }))}
              sampling={sampling}
              setSampling={setSampling}
              optional
              onClear={() => setDraft((current) => ({ ...current, secondaryColor: null }))}
              onAdd={() => setDraft((current) => ({ ...current, secondaryColor: suggestedSecondary }))}
            />
          </div>
          {(sampling || sampleStatus) && (
            <p className="color-help" aria-live="polite">
              {sampling ? `Tap the garment in the photo to sample the ${sampling} color.` : sampleStatus}
            </p>
          )}
        </div>
      )}

      <TagList tags={draft.tags} onChange={(tags) => setDraft((current) => ({ ...current, tags }))} />
    </section>
  );
}
