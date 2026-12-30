/**
 * Portable settings: which environment variables a local backup may carry,
 * how they are grouped, and the per-key value rules.
 *
 * The common language of a backup is the environment variable name: the web
 * server and the CLI read and write `.env`, the desktop app maps the same
 * names onto `config.json` and the OS keychain. The lists and the value rules
 * are mirrored in `shared/fixtures/portable-settings.json`, which the Rust
 * side checks for parity.
 *
 * Pure: no Node imports, so the web settings UI can bundle it too.
 */

export const SETTINGS_GROUPS = Object.freeze(["ai"]);

/** Non-secret configuration, stored in clear in `settings/config.json`. */
export const PORTABLE_CONFIG_KEYS = Object.freeze({
  ai: Object.freeze([
    "AI_PROVIDER",
    "OPENAI_VISION_MODEL",
    "OPENAI_IMAGE_MODEL",
    "OPENAI_IMAGE_QUALITY",
    "OPENAI_IMAGE_ROUTE",
    "OPENAI_RESPONSES_MODEL",
    "OPENAI_IMAGE_INPUT_FIDELITY",
    "OPENAI_GARMENT_MODEL",
    "OPENAI_MODELED_MODEL",
    "OPENAI_MODELED_PREMIUM_MODEL",
    "OPENAI_MODELED_QUALITY",
    "OPENAI_MODELED_PREMIUM_QUALITY",
    "OPENAI_JUDGE_MODEL",
    "OPENROUTER_VISION_MODEL",
    "OPENROUTER_IMAGE_MODEL",
    "OPENROUTER_IMAGE_QUALITY",
    "OPENROUTER_GARMENT_MODEL",
    "OPENROUTER_MODELED_MODEL",
    "OPENROUTER_MODELED_QUALITY",
    "OPENROUTER_MODELED_PREMIUM_MODEL",
    "OPENROUTER_MODELED_PREMIUM_QUALITY",
    "OPENROUTER_SUGGESTIONS_MODEL",
    "GEMINI_VISION_MODEL",
    "GEMINI_IMAGE_MODEL",
    "GEMINI_IMAGE_SIZE",
    "GEMINI_MODELED_MODEL",
    "GEMINI_MODELED_PREMIUM_MODEL",
    "GEMINI_SUGGESTIONS_MODEL",
    "GEMINI_JUDGE_MODEL",
    "MINIMAX_IMAGE_MODEL",
    "MINIMAX_GARMENT_MODEL",
    "MINIMAX_MODELED_MODEL",
    "MINIMAX_MODELED_PREMIUM_MODEL",
    "MINIMAX_IMAGE_RESPONSE_FORMAT",
    "MINIMAX_IMAGE_ASPECT_RATIO",
    "MINIMAX_PROMPT_OPTIMIZER",
    "MINIMAX_IMAGE_SEED",
  ]),
});

/** Secrets: only ever stored inside the encrypted `settings/secrets.json`. */
export const PORTABLE_SECRET_KEYS = Object.freeze({
  ai: Object.freeze([
    "OPENAI_API_KEY",
    "OPENROUTER_API_KEY",
    "GEMINI_API_KEY_TEST",
    "GEMINI_API_KEY_PROD",
    "MINIMAX_API_KEY",
  ]),
});

/**
 * Settings of the cloud sync that Wardrobe no longer has. Backups made by an
 * older version may list them: they are accepted there and dropped, without
 * being checked, shown or written. They are never exported.
 */
export const RETIRED_SETTING_KEYS = Object.freeze({
  config: Object.freeze([
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_FOLDER_ID",
    "CLOUDFLARE_R2_ACCOUNT_ID",
    "CLOUDFLARE_R2_JURISDICTION",
    "CLOUDFLARE_R2_BUCKET",
    "CLOUDFLARE_R2_PREFIX",
  ]),
  secret: Object.freeze(["GOOGLE_DRIVE_CLIENT_SECRET", "CLOUDFLARE_R2_ACCESS_KEY_ID", "CLOUDFLARE_R2_SECRET_ACCESS_KEY"]),
});

/** Every portable configuration key, in group order. */
export const PORTABLE_CONFIG_KEY_LIST = Object.freeze(SETTINGS_GROUPS.flatMap((group) => PORTABLE_CONFIG_KEYS[group]));
/** Every portable secret key, in group order. */
export const PORTABLE_SECRET_KEY_LIST = Object.freeze(SETTINGS_GROUPS.flatMap((group) => PORTABLE_SECRET_KEYS[group]));

/**
 * Keys that never travel in a backup: machine-bound settings, endpoint
 * overrides (a backup must not redirect a key to another host) and the
 * legacy `GEMINI_API_KEY` (`normalizePortableSettings` maps it onto
 * `GEMINI_API_KEY_PROD`). `*` matches any run of `A-Z`, `0-9` and `_`.
 */
export const NEVER_PORTABLE_PATTERNS = Object.freeze([
  "WARDROBE_*",
  "NODE_*",
  "*_API_BASE_URL",
  "GEMINI_API_KEY",
]);

export const LEGACY_GEMINI_KEY = "GEMINI_API_KEY";
export const MAX_CONFIG_VALUE_LENGTH = 512;
export const MAX_SECRET_VALUE_LENGTH = 4096;

const AI_PROVIDERS = Object.freeze(["openai", "openrouter", "gemini", "minimax"]);
const CONFIG_GROUP = new Map(SETTINGS_GROUPS.flatMap((group) => PORTABLE_CONFIG_KEYS[group].map((key) => [key, group])));
const SECRET_GROUP = new Map(SETTINGS_GROUPS.flatMap((group) => PORTABLE_SECRET_KEYS[group].map((key) => [key, group])));
const NEVER_MATCHERS = NEVER_PORTABLE_PATTERNS.map((pattern) => new RegExp(`^${pattern.replace(/\*/g, "[A-Z0-9_]*")}$`));

const RETIRED_KIND = new Map(Object.entries(RETIRED_SETTING_KEYS).flatMap(([kind, keys]) => keys.map((key) => [key, kind])));

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** `"config" | "secret" | "never" | "unknown"`. */
export function classifySettingKey(key) {
  if (typeof key !== "string") return "unknown";
  if (CONFIG_GROUP.has(key)) return "config";
  if (SECRET_GROUP.has(key)) return "secret";
  if (NEVER_MATCHERS.some((matcher) => matcher.test(key))) return "never";
  return "unknown";
}

/** `"config" | "secret"` for a `RETIRED_SETTING_KEYS` entry (what it was), otherwise null. */
export function retiredSettingKind(key) {
  return RETIRED_KIND.get(key) ?? null;
}

/** The settings group of a portable key (configuration or secret), or null. */
export function groupOfKey(key) {
  return CONFIG_GROUP.get(key) ?? SECRET_GROUP.get(key) ?? null;
}

/**
 * `null` when `value` may be stored for `key`, otherwise a reason code:
 * `unknown_key`, `not_a_string`, `empty`, `multiline`, `too_long` or
 * `invalid_value`. Values are written unquoted by `upsertEnvValues` and read
 * back by `parseEnv`, so everything that parser would reinterpret (surrounding
 * whitespace, `#`, a leading quote) is refused rather than escaped.
 * The value itself never appears in the result.
 */
export function portableValueError(key, value) {
  const kind = classifySettingKey(key);
  if (kind !== "config" && kind !== "secret") return "unknown_key";
  if (typeof value !== "string") return "not_a_string";
  if (value === "") return "empty";
  if (/[\r\n]/.test(value)) return "multiline";
  const max = kind === "secret" ? MAX_SECRET_VALUE_LENGTH : MAX_CONFIG_VALUE_LENGTH;
  if (value.length > max) return "too_long";
  if (value.includes("\0") || value.trim() !== value || value.includes("#") || /^["'`]/.test(value)) return "invalid_value";
  if (key === "AI_PROVIDER") return AI_PROVIDERS.includes(value) ? null : "invalid_value";
  return null;
}

function sortedObject(entries) {
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * Keeps only allowlisted keys with valid values, in their own half
 * (configuration or secrets), sorted by key. The legacy `GEMINI_API_KEY`
 * becomes `GEMINI_API_KEY_PROD` when that is missing. Returns
 * `{ config, secrets, dropped: [{ key, reason }] }`; `dropped` never holds a
 * value. Reasons: the `portableValueError` codes, `never_portable`,
 * `misplaced` (a secret offered as configuration or the reverse) and
 * `superseded` (legacy Gemini key next to `GEMINI_API_KEY_PROD`). Retired keys
 * are left out without being reported.
 */
export function normalizePortableSettings({ config = {}, secrets = {} } = {}) {
  const dropped = [];
  const result = { config: [], secrets: [] };
  const input = {
    config: config && typeof config === "object" ? config : {},
    secrets: secrets && typeof secrets === "object" ? secrets : {},
  };
  const secretInput = { ...input.secrets };
  if (own(secretInput, LEGACY_GEMINI_KEY)) {
    const legacy = secretInput[LEGACY_GEMINI_KEY];
    delete secretInput[LEGACY_GEMINI_KEY];
    const prod = secretInput.GEMINI_API_KEY_PROD;
    if (prod === undefined || prod === null || prod === "") secretInput.GEMINI_API_KEY_PROD = legacy;
    else dropped.push({ key: LEGACY_GEMINI_KEY, reason: "superseded" });
  }
  for (const [half, values, expected] of [["config", input.config, "config"], ["secrets", secretInput, "secret"]]) {
    for (const key of Object.keys(values)) {
      if (retiredSettingKind(key)) continue;
      const kind = classifySettingKey(key);
      if (kind === "never") { dropped.push({ key, reason: "never_portable" }); continue; }
      if (kind === "unknown") { dropped.push({ key, reason: "unknown_key" }); continue; }
      if (kind !== expected) { dropped.push({ key, reason: "misplaced" }); continue; }
      const reason = portableValueError(key, values[key]);
      if (reason) { dropped.push({ key, reason }); continue; }
      result[half].push([key, values[key]]);
    }
  }
  dropped.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { config: sortedObject(result.config), secrets: sortedObject(result.secrets), dropped };
}
