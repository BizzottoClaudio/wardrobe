// Neumorphic skin: which file may style which selector. Longest pattern wins;
// a trailing * is a prefix, anything else is an exact class name.
export const OWNERSHIP = {
  "shared-controls.css": ["primary-button", "secondary-button", "delete-button", "icon-button", "field", "select-menu", "status", "ai-mode-switch*", "overview-panel-head*", "details-label", "search-error", "action-spacer"],
  "shared-panel.css": ["viewer", "viewer-*", "confirm-layer", "confirm-dialog*", "cheat-confirm*", "modeled-hero*", "outfit-stack*", "editable-title*"],
  "shared-photo.css": ["stage-*", "generate-*", "tier-menu*", "sheet-menu*", "refine-composer*", "modeled-photo-spinner"],
  "wardrobe.css": ["gallery-*", "category-nav*", "color-filter-btn", "piece-count"],
  "shell.css": ["app-shell*"],
  "chrome.css": ["top-action*", "ai-action*", "bottom-nav*", "mobile-*", "setup-trigger__badge", "popover-identity*", "popover-eyebrow"],
  "settings.css": ["settings-*", "onboarding*", "photo-guide-*", "provider-switch*"],
  "backup.css": ["drive-*", "r2-*", "archive-provider*", "local-backup-*", "link-button", "local-backup"],
  "import.css": ["import-*"],
  "item-sheet.css": ["item-*", "variant-*", "detail-*", "color-slot*", "selected-color-control*", "palette", "editable-tag*", "tag-input-row*", "save-bar*", "sample-*", "add-secondary-button", "viewer-toolbar*", "viewer-art-floating", "colors-editor", "tag-editor", "selected-color-copy", "empty-color-slot"],
  "add-variant.css": ["add-variant-*", "variant-method-picker*", "variant-photo-upload*", "sheet-field*"],
  "color-profile.css": ["color-*", "palette-*", "drape-*", "certified-*", "season-*"],
  "declutter.css": ["declutter-*"],
  "mirror.css": ["mirror-*"],
  "overview.css": ["overview-*"],
  "outfits.css": ["outfit-*", "nudge-banner*", "outfits-*"],
  "suggestions.css": ["suggestion-*", "style-memo*", "occasion-*", "deck*", "heart-*"],
  "piece-picker.css": ["piece-picker*"],
  "cheat-editor.css": ["cheat-*"],
  "cheat-collection.css": ["cheat-collection*", "cheat-card*", "cheat-message*", "cheat-fullscreen*", "cheat-preview-*"],
  "inspo.css": ["inspo-*", "wishlist-*"],
};
// data-slot of the ui/ components (and [data-skin-part]) by file.
export const SLOTS = {
  "shell.css": ["sidebar*"],
  "ui.css": ["alert*", "button", "dialog*", "empty*", "field*", "label", "progress*", "radio-group*", "spinner", "switch*", "tooltip*"],
  "ui-extra.css": ["*"],
};
// State classes: never style them alone, only together with an owned class.
export const STATES = ["active", "selected", "over", "error", "compact", "editing", "sampling", "shake", "do", "dont", "has-photo", "has-modeled-image"]; // plus every is-*
// Rules with no element behind them (no JSX uses the class): do not port.
export const DEAD = ["app-top-bar*", "app-view-switch*", "setup-trigger", "edit-button", "header-action-btn", "unsaved-notice", "native-color", "modeled-heading", "viewer-swatch*", "viewer-text-close", "color-controls", "detail-tags", "inspo-card", "inspo-drop-btn", "mirror-trigger", "mobile-header", "archive-provider__active", "r2-progress"];
/** [] = nobody, two entries = a hole in the map. */
export function ownerOf(name) {
  let best = [], len = -1;
  for (const [file, pats] of Object.entries(OWNERSHIP)) for (const p of pats) {
    const pre = p.endsWith("*"), stem = pre ? p.slice(0, -1) : p;
    if (pre ? name.startsWith(stem) : name === stem) {
      const l = pre ? stem.length : 1000;
      if (l > len) { best = [file]; len = l; } else if (l === len) best.push(file);
    }
  }
  return best;
}
