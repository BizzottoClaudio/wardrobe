// Storage › Export backup and Import existing data with a backup file
// (docs/local-backup-feature-04.md): the outcome views, the passphrase flow,
// progress events, and a settings group refused before the import.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";
import { BackupProgress, ExportResult, ImportResult, StorageSection } from "../src/sections/StorageSection.jsx";
import { backupFileName, formatBackupProgress, validateBackupPassphrase } from "../src/validation.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const PASSPHRASE = "correct horse battery staple";
const CONFIG = {
  config: { port: 5173, data_dir: null, cache_dir: null },
  data_dir: "/u/data", cache_dir: "/u/cache", default_data_dir: "/u/data", default_cache_dir: "/u/cache", default_port: 5173,
};
const SECRETS = { OPENAI_API_KEY: { present: true, last4: "1234" }, GEMINI_API_KEY_PROD: { present: false } };
const INSPECTED = {
  status: "inspected",
  backup: { backupId: "b1", createdAt: "2026-12-02T10:15:00.000Z", appVersion: "0.2.0", source: "web" },
  archive: { files: 120, bytes: 3 * 1024 * 1024, archiveGeneration: 7, aiMode: "test" },
  settings: { config: { AI_PROVIDER: "gemini" }, secretNames: ["GEMINI_API_KEY_TEST"], passphrase: "required", invalid: [] },
  groups: [
    { group: "ai", label: "AI", config: { AI_PROVIDER: "gemini" }, secretNames: ["GEMINI_API_KEY_TEST"], invalid: [], problem: null },
  ],
};

let container;
let root;

async function render(element) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(element); });
  await settle();
}

async function settle() {
  for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
}

function button(text) {
  return [...container.querySelectorAll("button")].find((node) => node.textContent.trim() === text);
}

function checkbox(text) {
  return [...container.querySelectorAll("label.check")].find((node) => node.textContent.trim().startsWith(text))?.querySelector("input");
}

async function click(node) {
  expect(node, "element to click").toBeTruthy();
  await act(async () => { node.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  await settle();
}

async function type(node, value) {
  expect(node, "input to type in").toBeTruthy();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(node, value);
  await act(async () => { node.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle();
}

/** A fake Rust side; `replies[cmd]` is a value, a function of the args, or a list consumed in order. */
function backend(replies) {
  const calls = [];
  mockIPC((cmd, args) => {
    calls.push([cmd, args]);
    if (cmd === "cache_status") return { cache_dir: "/u/cache", transformers: { path: "/u/cache/transformers", exists: false, bytes: 0 }, drapes: { path: "/u/cache/drapes", exists: false, bytes: 0 } };
    if (!(cmd in replies)) throw new Error(`unexpected command ${cmd}`);
    const reply = Array.isArray(replies[cmd]) ? replies[cmd].shift() : replies[cmd];
    return typeof reply === "function" ? reply(args) : reply;
  }, { shouldMockEvents: true });
  return calls;
}

beforeEach(() => { document.body.innerHTML = ""; });
afterEach(async () => {
  await act(async () => { root?.unmount(); });
  clearMocks();
});

describe("backup helpers", () => {
  it("names the file in local time", () => {
    expect(backupFileName(new Date(2026, 11, 2, 9, 5, 7))).toBe("wardrobe-backup-20261202-090507.zip");
    expect(backupFileName(new Date(2026, 11, 2, 9, 5, 7), "originals")).toBe("wardrobe-originals-20261202-090507.zip");
  });
  it("checks the passphrase like the CLI", () => {
    expect(validateBackupPassphrase("", "")).toBe("Enter a passphrase.");
    expect(validateBackupPassphrase("   ", "   ")).toBe("Enter a passphrase.");
    expect(validateBackupPassphrase("eleven char", "eleven char")).toBe("Use at least 12 characters.");
    expect(validateBackupPassphrase("x".repeat(1025))).toBe("Use at most 1024 characters.");
    expect(validateBackupPassphrase(PASSPHRASE, `${PASSPHRASE}!`)).toBe("The two passphrases differ.");
    expect(validateBackupPassphrase(PASSPHRASE, PASSPHRASE)).toBe("");
    // Without a confirmation field (import) only the length counts.
    expect(validateBackupPassphrase(PASSPHRASE)).toBe("");
  });
  it("formats progress", () => {
    expect(formatBackupProgress({ phase: "writing", files: 1200, doneFiles: 300, bytes: 2048, doneBytes: 1024 }))
      .toBe("Writing the backup file · 300/1,200 files · 1.0 KB of 2.0 KB");
    expect(formatBackupProgress({ phase: "scanning", files: 0, doneFiles: 0, bytes: 0, doneBytes: 0 })).toBe("Checking the wardrobe");
    expect(formatBackupProgress(null)).toBe("");
  });
});

describe("outcome views", () => {
  it("shows an export with setting names only", async () => {
    await render(<ExportResult outcome={{ status: "exported", to: "/u/b.zip", backupId: "b1", files: 12, bytes: 2048, zipBytes: 4096, settings: { config: ["AI_PROVIDER"], secrets: ["OPENAI_API_KEY"] }, warnings: ["Setting X was not exported (empty)"] }} />);
    expect(container.textContent).toContain("Saved /u/b.zip (4.0 KB): 12 files");
    expect(container.textContent).toContain("Settings included: AI_PROVIDER.");
    expect(container.textContent).toContain("encrypted with your passphrase: OPENAI_API_KEY.");
    expect(container.textContent).toContain("Setting X was not exported");
  });
  it("lists the problems of a failed export", async () => {
    await render(<ExportResult outcome={{ status: "failed", exitCode: 2, code: "archive_invalid", message: "The wardrobe in the data directory is not valid.", errors: ["Missing image imported/a.png"] }} />);
    expect(container.textContent).toContain("is not valid");
    expect(container.querySelector(".errors li").textContent).toBe("Missing image imported/a.png");
  });
  it("reports settings per group after an import", async () => {
    await render(<ImportResult outcome={{
      status: "imported", files: 3, bytes: 10, warnings: [], to: "/u/data", backup: null,
      settings: { applied: [], failed: [{ group: "ai", reason: "keychain: access denied" }], skipped: [] },
      rejected: [],
    }} />);
    expect(container.textContent).toContain("Data imported. AI settings were not applied: keychain: access denied");
    await act(async () => {
      root.render(<ImportResult outcome={{
        status: "imported", files: 3, bytes: 10, warnings: [], to: "/u/data", backup: null,
        settings: { applied: ["ai"], failed: [], skipped: [] }, rejected: [],
      }} />);
    });
    expect(container.textContent).toContain("Settings applied: AI.");
  });
  it("shows progress", async () => {
    await render(<BackupProgress label="Exporting…" progress={{ operation: "export", phase: "writing", files: 4, doneFiles: 1, bytes: 100, doneBytes: 50 }} />);
    expect(container.textContent).toContain("Writing the backup file · 1/4 files");
    expect(container.querySelector("progress").value).toBe(0.5);
    await act(async () => { root.render(<BackupProgress label="Exporting…" progress={null} />); });
    expect(container.textContent).toContain("Exporting…");
  });
});

describe("Export", () => {
  it("asks for a matching passphrase, sends it once and forgets it", async () => {
    let finish;
    const calls = backend({
      pick_backup_destination: "/u/backups/wardrobe-backup.zip",
      data_export: () => new Promise((resolve) => { finish = resolve; }),
    });
    await render(<StorageSection config={CONFIG} secrets={SECRETS} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    const card = container.querySelector('[data-testid="export-backup"]');
    // Everything, with settings and keys, is the default: only the passphrase is missing.
    expect(checkbox("Include the API keys").checked).toBe(true);
    expect(checkbox("Include the AI settings").checked).toBe(true);
    expect(button("Export…").disabled).toBe(true);
    expect(card.textContent).toContain("Choose a passphrase, or untick the keys.");
    const field = card.querySelector("#export-passphrase");
    expect(field.type).toBe("password");
    await type(field, "too short");
    expect(card.querySelector('[data-testid="export-passphrase-error"]').textContent).toBe("Use at least 12 characters.");
    expect(button("Export…").disabled).toBe(true);
    await type(field, PASSPHRASE);
    await type(card.querySelector("#export-confirm"), PASSPHRASE);
    expect(card.querySelector('[data-testid="export-passphrase-error"]')).toBeNull();
    await click(button("Export…"));

    const pick = calls.find(([cmd]) => cmd === "pick_backup_destination");
    expect(pick[1].fileName).toMatch(/^wardrobe-backup-\d{8}-\d{6}\.zip$/);
    expect(calls).toContainEqual(["data_export", { to: "/u/backups/wardrobe-backup.zip", options: { content: "all", settings: true, secrets: true, passphrase: PASSPHRASE } }]);
    // Progress events while it runs.
    await act(async () => { await emit("backup-progress", { operation: "import", phase: "placing", files: 1, doneFiles: 1, bytes: 1, doneBytes: 1 }); });
    await act(async () => { await emit("backup-progress", { operation: "export", phase: "writing", files: 10, doneFiles: 4, bytes: 2048, doneBytes: 1024 }); });
    await settle();
    expect(card.querySelector('[data-testid="backup-progress"]').textContent).toContain("Writing the backup file · 4/10 files");
    await act(async () => { finish({ status: "exported", to: "/u/backups/wardrobe-backup.zip", backupId: "b1", files: 10, bytes: 2048, zipBytes: 3000, settings: { config: ["AI_PROVIDER"], secrets: ["OPENAI_API_KEY"] }, warnings: [] }); });
    await settle();
    expect(card.querySelector('[data-testid="export-result"]').textContent).toContain("Saved /u/backups/wardrobe-backup.zip");
    expect(card.querySelector('[data-testid="backup-progress"]')).toBeNull();
    // The passphrase is gone from the fields and the page.
    expect(card.querySelector("#export-passphrase").value).toBe("");
    expect(container.innerHTML).not.toContain(PASSPHRASE);
  });

  it("exports only photos, without settings or keys", async () => {
    const calls = backend({
      pick_backup_destination: "/u/photos.zip",
      data_export: { status: "exported", to: "/u/photos.zip", backupId: "b1", files: 3, bytes: 2048, zipBytes: 3000, settings: null, warnings: [] },
    });
    await render(<StorageSection config={CONFIG} secrets={SECRETS} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    await click(checkbox("Original photos only"));
    expect(checkbox("Include the API keys")).toBeUndefined();
    expect(container.querySelector("#export-passphrase")).toBeNull();
    await click(button("Export…"));
    expect(calls.find(([cmd]) => cmd === "pick_backup_destination")[1].fileName).toMatch(/^wardrobe-originals-/);
    expect(calls).toContainEqual(["data_export", { to: "/u/photos.zip", options: { content: "originals", settings: false, secrets: false, passphrase: null } }]);
    const result = container.querySelector('[data-testid="export-result"]').textContent;
    expect(result).toContain("3 files, 2.0 KB of photos.");
    expect(result).not.toContain("Settings");
  });

  it("exports without settings and does nothing when the dialog is cancelled", async () => {
    const calls = backend({
      pick_backup_destination: [null, "/u/b.zip"],
      data_export: { status: "failed", exitCode: 2, code: "backup_unportable_path", message: "Some files in the wardrobe have names that cannot be copied to every system.", errors: ["imported/CON.png (reserved_name)"] },
    });
    await render(<StorageSection config={CONFIG} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    // No key stored: the keys cannot be ticked and no passphrase is asked.
    expect(checkbox("Include the API keys").disabled).toBe(true);
    await click(checkbox("Include the AI settings"));
    await click(button("Export…"));
    expect(calls.some(([cmd]) => cmd === "data_export")).toBe(false);
    await click(button("Export…"));
    expect(calls).toContainEqual(["data_export", { to: "/u/b.zip", options: { content: "all", settings: false, secrets: false, passphrase: null } }]);
    expect(container.querySelector('[data-testid="export-result"]').textContent).toContain("imported/CON.png (reserved_name)");
  });
});

describe("Import backup file", () => {
  it("previews the backup, retries a wrong passphrase, unticks a refused group, then imports", async () => {
    const calls = backend({
      pick_backup_file: "/u/Downloads/wardrobe-backup.zip",
      backup_inspect: INSPECTED,
      data_import: [
        { status: "failed", exitCode: 2, code: "passphrase_invalid", message: "Wrong passphrase.", errors: [], settings: null, rejected: [] },
        { status: "failed", exitCode: null, code: "settings_rejected", message: "Some settings in this backup cannot be applied on this computer.", errors: ["AI: GEMINI_API_KEY_TEST is not a single line"], settings: null, rejected: [{ group: "ai", reason: "GEMINI_API_KEY_TEST is not a single line" }] },
        { status: "targetPopulated", to: "/u/data", message: "already", settings: null, rejected: [] },
        { status: "imported", files: 120, bytes: 3145728, warnings: [], to: "/u/data", backup: "/u/data.before-import-x", settings: null, rejected: [] },
      ],
    });
    await render(<StorageSection config={CONFIG} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    await click(button("Import backup file…"));
    expect(calls).toContainEqual(["backup_inspect", { from: "/u/Downloads/wardrobe-backup.zip" }]);
    const preview = container.querySelector('[data-testid="backup-preview"]');
    expect(preview.textContent).toContain("0.2.0 (web app)");
    expect(preview.textContent).toContain("120 files, 3.0 MB");
    expect(preview.textContent).toContain("TEST");
    expect(preview.textContent).toContain("AI_PROVIDER = gemini");
    expect(preview.textContent).toContain("GEMINI_API_KEY_TEST (encrypted)");
    // No group chosen: no passphrase needed.
    expect(preview.querySelector("#import-passphrase")).toBeNull();
    await click(checkbox("Apply the AI settings"));
    expect(button("Import").disabled).toBe(true);
    await type(preview.querySelector("#import-passphrase"), "the wrong passphrase");
    await click(button("Import"));
    expect(calls.filter(([cmd]) => cmd === "data_import")[0][1]).toEqual({
      from: "/u/Downloads/wardrobe-backup.zip", replace: false, settings: { groups: ["ai"], passphrase: "the wrong passphrase" },
    });
    expect(container.querySelector('[data-testid="import-passphrase-error"]').textContent).toBe("Wrong passphrase.");
    expect(container.querySelector('[data-testid="backup-preview"]')).toBeTruthy();

    await type(container.querySelector("#import-passphrase"), PASSPHRASE);
    await click(button("Import"));
    // Refused before anything changed: unticked, with the reason.
    expect(checkbox("Apply the AI settings").checked).toBe(false);
    expect(checkbox("Apply the AI settings").disabled).toBe(true);
    expect(container.querySelector('[data-testid="backup-group-ai"]').textContent).toContain("is not a single line");

    await click(button("Import"));
    expect(calls.filter(([cmd]) => cmd === "data_import")[2][1].settings).toBeNull();
    // Replace keeps the same choice.
    await click(button("Replace"));
    expect(calls.filter(([cmd]) => cmd === "data_import")[3][1]).toEqual({
      from: "/u/Downloads/wardrobe-backup.zip", replace: true, settings: null,
    });
    const result = container.querySelector('[data-testid="import-result"]').textContent;
    expect(result).toContain("Imported 120 files");
    expect(container.querySelector('[data-testid="backup-preview"]')).toBeNull();
    expect(container.innerHTML).not.toContain(PASSPHRASE);
  });

  it("previews and imports a photo-only file without asking to replace the wardrobe", async () => {
    const calls = backend({
      pick_backup_file: "/u/wardrobe-originals.zip",
      backup_inspect: { ...INSPECTED, backup: { ...INSPECTED.backup, content: "originals" }, archive: { files: 7, bytes: 2048, archiveGeneration: 7, aiMode: null }, settings: null, groups: [] },
      data_import: {
        status: "imported", files: 3, bytes: 2048, warnings: [], to: "/u/data", backup: null, settings: null, rejected: [],
        photos: { added: 2, replaced: 1, same: 3, unlinked: 1, replacedCopies: "/u/data/.local-backup/replaced-photos-x" },
      },
    });
    await render(<StorageSection config={CONFIG} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    await click(button("Import backup file…"));
    const preview = container.querySelector('[data-testid="backup-preview"]').textContent;
    expect(preview).toContain("Original photos only: 7 files");
    expect(preview).toContain("Items, outfits and tags do not change.");
    expect(preview).not.toContain("replaced, not merged");
    await click(button("Import"));
    expect(calls).toContainEqual(["data_import", { from: "/u/wardrobe-originals.zip", replace: false, settings: null }]);
    const result = container.querySelector('[data-testid="import-result"]').textContent;
    expect(result).toContain("Photos imported: 2 added, 1 replaced, 3 already here, 1 left out because no item uses them.");
    expect(result).toContain("replaced-photos-x");
  });

  it("imports a folder as before and shows a backup that cannot be read", async () => {
    const calls = backend({
      pick_directory: "/u/old/data",
      data_import: { status: "imported", files: 2, bytes: 10, warnings: [], to: "/u/data", backup: null, settings: null, rejected: [] },
      pick_backup_file: "/u/broken.zip",
      backup_inspect: { status: "failed", exitCode: 2, code: "backup_invalid", message: "This file is not a valid Wardrobe backup, or it is damaged.", errors: ["data/a.png: hash"], groups: [] },
    });
    await render(<StorageSection config={CONFIG} info={{ platform: "windows" }} onConfigChanged={() => {}} />);
    await click(button("Import data folder…"));
    expect(calls).toContainEqual(["data_import", { from: "/u/old/data", replace: false, settings: null }]);
    expect(container.querySelector('[data-testid="import-result"]').textContent).toContain("Imported 2 files");
    await click(button("Import backup file…"));
    expect(container.querySelector('[data-testid="backup-preview"]')).toBeNull();
    expect(container.querySelector('[data-testid="import-result"]').textContent).toContain("not a valid Wardrobe backup");
  });
});
