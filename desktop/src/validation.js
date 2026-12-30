// Pure helpers for the control panel: validation that mirrors the Rust side
// (src-tauri/src/config.rs), so the user sees a message before saving, and
// formatting. Rust validates again; these never replace that check.

/** The secrets the panel manages (src-tauri/src/secrets.rs SECRET_NAMES). */
export const SECRET_NAMES = [
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY",
  "GEMINI_API_KEY_TEST",
  "GEMINI_API_KEY_PROD",
  "MINIMAX_API_KEY",
];
/** Never written by the app, also refused as an override. */
const LEGACY_SECRET_NAMES = ["GEMINI_API_KEY"];
/** Set by the shell from its own settings (config.rs SHELL_OWNED_KEYS). */
export const SHELL_OWNED_KEYS = [
  "WARDROBE_DATA_DIR",
  "WARDROBE_CACHE_DIR",
  "WARDROBE_MANAGED_CONFIG",
  "WARDROBE_ALLOWED_HOSTS",
  "AI_PROVIDER",
  "NODE_OPTIONS",
];
export const DEFAULT_PORT = 5173;

export const PROVIDERS = [
  { id: "openai", label: "OpenAI", keys: ["OPENAI_API_KEY"] },
  { id: "openrouter", label: "OpenRouter", keys: ["OPENROUTER_API_KEY"] },
  { id: "gemini", label: "Gemini", keys: ["GEMINI_API_KEY_TEST", "GEMINI_API_KEY_PROD"] },
  { id: "minimax", label: "MiniMax", keys: ["MINIMAX_API_KEY"] },
];
/** The server's default when AI_PROVIDER is not set. */
export const DEFAULT_PROVIDER = "openai";

const KEY_LINE = /^[A-Z0-9_]+=/;

/**
 * Parses the Advanced textarea: one `KEY=value` per line. Blank lines and
 * lines starting with `#` are skipped (and not kept). Returns the ordered
 * entries and one message per rejected line.
 */
export function parseOverrides(text) {
  const entries = [];
  const errors = [];
  const seen = new Set();
  String(text ?? "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const at = `Line ${index + 1}`;
    if (!line || line.startsWith("#")) return;
    if (!KEY_LINE.test(line)) {
      errors.push({ line: index + 1, message: `${at}: write KEY=value, with KEY in capital letters, digits and _` });
      return;
    }
    const split = line.indexOf("=");
    const key = line.slice(0, split);
    const value = line.slice(split + 1).trim();
    if (SECRET_NAMES.includes(key) || LEGACY_SECRET_NAMES.includes(key)) {
      errors.push({ line: index + 1, message: `${at}: ${key} is a secret, use the key fields above` });
    } else if (key === "AI_PROVIDER") {
      errors.push({ line: index + 1, message: `${at}: choose the provider with the Provider select above` });
    } else if (SHELL_OWNED_KEYS.includes(key)) {
      errors.push({ line: index + 1, message: `${at}: ${key} is set by the desktop app itself (Storage section)` });
    } else if (seen.has(key)) {
      errors.push({ line: index + 1, message: `${at}: ${key} appears twice` });
    } else {
      seen.add(key);
      entries.push({ key, value });
    }
  });
  return { entries, errors };
}

export function formatOverrides(entries) {
  return (entries ?? []).map(({ key, value }) => `${key}=${value}`).join("\n");
}

/** `{ port }` for a valid port, `{ error }` otherwise. */
export function validatePort(text) {
  const trimmed = String(text ?? "").trim();
  if (!/^\d+$/.test(trimmed)) return { error: "Enter a port number between 1 and 65535." };
  const port = Number(trimmed);
  if (port < 1 || port > 65535) return { error: "Enter a port number between 1 and 65535." };
  return { port };
}

/** A single-line, non-empty key. Mirrors secrets::normalize_value. */
export function validateSecretValue(text) {
  const value = String(text ?? "").trim();
  if (!value) return "Paste the key first.";
  if (/[\r\n\0]/.test(value)) return "The key must be a single line.";
  return null;
}

/** "Not set", "Set, ends with …ab12", or "Set" for short values. */
export function secretLabel(status) {
  if (!status?.present) return "Not set";
  return status.hint && status.hint !== "…" ? `Set, ends with ${status.hint}` : "Set";
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return `${size >= 100 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
}

export function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days) return `${days} d ${hours} h`;
  if (hours) return `${hours} h ${minutes} min`;
  if (minutes) return `${minutes} min`;
  return `${total} s`;
}

/**
 * The badge next to a section in the rail, or null for none:
 * `{ kind: "ok" | "attention" | "error" | "info", label, text? }`.
 * A check ("ok") means everything the section needs is set; sections with
 * nothing required (Storage, General) never get one. Null while the data
 * is still loading, so nothing flashes at launch.
 */
export function sectionStatus(id, { config, secrets, server, updates } = {}) {
  switch (id) {
    case "status":
      // A failed server outranks an update: both live on the Status screen.
      if (server?.state === "failed") return { kind: "error", label: "Server failed" };
      return updates?.state === "available" && !updates.skipped ? { kind: "info", label: "update available", text: "1" } : null;
    case "ai": {
      if (!config || !secrets) return null;
      // Same rule as secrets::has_provider_key: only the selected provider's key counts.
      const provider = PROVIDERS.find((p) => p.id === (config.config?.provider ?? DEFAULT_PROVIDER));
      if (!provider) return { kind: "attention", label: "Choose a provider" };
      if (provider.keys.some((name) => secrets[name]?.error)) return { kind: "attention", label: "The keychain could not be read" };
      return provider.keys.some((name) => secrets[name]?.present)
        ? { kind: "ok", label: `${provider.label} key set` }
        : { kind: "attention", label: `${provider.label} key missing` };
    }
    case "remote":
      return config?.config?.remote_access ? { kind: "ok", label: "Remote access on" } : null;
    default:
      return null;
  }
}

export function stateLabel(state) {
  switch (state?.state) {
    case "running": return state.adopted ? `Running on port ${state.port} (server started outside the app)` : `Running on port ${state.port}`;
    case "starting": return `Starting on port ${state.port}…`;
    case "failed": return "Failed";
    case "stopped": return "Stopped";
    default: return "…";
  }
}

/** "just now", "3 minutes ago", "2 hours ago", "4 days ago" for Unix seconds. */
export function formatAgo(unixSeconds, nowMs = Date.now()) {
  const seconds = Math.max(0, Math.floor(nowMs / 1000 - Number(unixSeconds)));
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return plural(Math.floor(seconds / 60), "minute");
  if (seconds < 86400) return plural(Math.floor(seconds / 3600), "hour");
  return plural(Math.floor(seconds / 86400), "day");
}

/** The panel's last-check line for an updater status. */
export function lastCheckLabel(status, nowMs = Date.now()) {
  if (!status) return "";
  const failure = status.lastFailure;
  if (failure && (status.lastChecked == null || failure.at >= status.lastChecked)) {
    return `Last check failed ${formatAgo(failure.at, nowMs)}: ${failure.reason}`;
  }
  if (status.lastChecked != null) return `Checked ${formatAgo(status.lastChecked, nowMs)}`;
  return "Not checked yet";
}

// ---------------------------------------------------------------------------
// Local backup files (docs/local-backup-feature-04.md)
// ---------------------------------------------------------------------------

/** The settings groups of a backup, in display order (src-tauri/src/backup.rs). */
export const BACKUP_GROUPS = [
  { id: "ai", label: "AI" },
];

export function backupGroupLabel(id) {
  return BACKUP_GROUPS.find((group) => group.id === id)?.label ?? id;
}

/** What an export can hold (`--content` of the CLI), in display order. */
export const EXPORT_CHOICES = [
  { id: "all", label: "Everything", hint: "Items, tags, outfits, cheat sheets, inspirations and every photo. This is the one that restores a wardrobe." },
  { id: "originals", label: "Original photos only", hint: "The photos you uploaded and the reference photos." },
  { id: "generated", label: "Generated and edited photos only", hint: "Cutouts, modeled photos, outfits, cheat sheets and inspirations." },
];

export function exportChoiceLabel(id) {
  return EXPORT_CHOICES.find((choice) => choice.id === id)?.label ?? id;
}

/** `wardrobe-backup-YYYYMMDD-HHmmss.zip` in local time (`wardrobe-originals-…` for photos), like the CLI's `backupFileName`. */
export function backupFileName(date = new Date(), content = "all") {
  const pad = (value) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `wardrobe-${content === "all" ? "backup" : content}-${day}-${time}.zip`;
}

export const MIN_BACKUP_PASSPHRASE = 12;
export const MAX_BACKUP_PASSPHRASE = 1024;

/**
 * The passphrase for the keys and tokens of a backup: 12 to 1024 characters
 * (code points after NFC, as the CLI counts them). With `confirm` (export),
 * both fields must match. Returns an error message or "".
 */
export function validateBackupPassphrase(passphrase, confirm) {
  const value = String(passphrase ?? "");
  if (!value.trim()) return "Enter a passphrase.";
  const length = [...value.normalize("NFC")].length;
  if (length < MIN_BACKUP_PASSPHRASE) return `Use at least ${MIN_BACKUP_PASSPHRASE} characters.`;
  if (length > MAX_BACKUP_PASSPHRASE) return `Use at most ${MAX_BACKUP_PASSPHRASE} characters.`;
  if (confirm !== undefined && confirm !== value) return "The two passphrases differ.";
  return "";
}

const BACKUP_PHASES = {
  scanning: "Checking the wardrobe",
  writing: "Writing the backup file",
  extracting: "Extracting",
  verifying: "Verifying",
  placing: "Moving the data into place",
};

/** "Writing the backup file · 12/30 files · 1.2 MB of 3.4 MB" for a `backup-progress` event. */
export function formatBackupProgress(progress) {
  if (!progress) return "";
  const parts = [BACKUP_PHASES[progress.phase] ?? "Working"];
  if (progress.files) parts.push(`${(progress.doneFiles ?? 0).toLocaleString("en-US")}/${progress.files.toLocaleString("en-US")} files`);
  if (progress.bytes) parts.push(`${formatBytes(progress.doneBytes)} of ${formatBytes(progress.bytes)}`);
  return parts.join(" · ");
}

/** "TEST", "PROD" or "Not set" for a backup's `aiMode`. */
export function aiModeLabel(mode) {
  if (mode === "test") return "TEST";
  if (mode === "prod") return "PROD";
  return "Not set";
}

/** Error codes after which the import card stays open (nothing changed). */
export const BACKUP_RETRY_CODES = ["passphrase_invalid", "passphrase_required", "passphrase_weak", "settings_rejected"];
