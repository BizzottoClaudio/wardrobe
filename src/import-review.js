// The review of an import, reasoned without React so node can test it: which
// photo each detected garment came from, what state its card is in, what one
// press of "Approve" does, and what happened when it ran.
//
// Approving several pieces at once is not a route of its own. Each piece goes
// through the calls a single approval always used (save the details, approve
// the stage), one piece after the other; a piece that fails stays in review with
// its error, and the ones approved before and after it stay approved.

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The key a job's card is grouped by: the uploaded photo, or the job alone for an old job without one. */
export function photoKeyOf(job) {
  return job?.originalAssetUrl || `job:${job?.id}`;
}

/** Jobs grouped by the photo they were found in, in the order each photo first appears. */
export function groupJobsByPhoto(jobs) {
  const groups = new Map();
  for (const job of jobs) {
    const key = photoKeyOf(job);
    if (!groups.has(key)) groups.set(key, { key, originalAssetUrl: job.originalAssetUrl || null, jobs: [] });
    groups.get(key).jobs.push(job);
  }
  return [...groups.values()];
}

/**
 * What a card is showing:
 * - "garment": the cutout is ready, approving adds the piece to the wardrobe;
 * - "crop": the piece was found in the photo, approving starts its cutout;
 * - "cleanup": the cutout came back with some background, fixed in Details;
 * - "failed": the cutout failed and can be tried again;
 * - "working": the cutout is being made.
 */
export function cardPhase(job) {
  const crop = job?.stages?.crop;
  const garment = job?.stages?.garment;
  if (garment?.status === "review") return "garment";
  if (crop?.status === "review") return "crop";
  if (garment?.status === "failed" && garment.failedAssetUrl) return "cleanup";
  if (job?.error || crop?.status === "failed" || garment?.status === "failed") return "failed";
  return "working";
}

/** The picture a card shows: the cutout once there is one, the crop before it. */
export function cardImage(job) {
  const stages = job?.stages || {};
  return stages.garment?.assetUrl || stages.garment?.failedAssetUrl || stages.crop?.assetUrl || job?.originalAssetUrl || "";
}

/** Why a draft cannot be approved yet, or null. */
export function draftProblem(draft) {
  if (!draft) return "Missing details";
  if (!String(draft.name || "").trim()) return "Add a name";
  if (!HEX_COLOR.test(draft.color || "")) return "Pick a color";
  if (draft.secondaryColor && !HEX_COLOR.test(draft.secondaryColor)) return "Fix the second color";
  return null;
}

/** The metadata a draft saves: tags typed with commas become a list, an empty second color none. */
export function metadataFromDraft(draft) {
  const tags = Array.isArray(draft.tags) ? draft.tags : String(draft.tags || "").split(",");
  return {
    ...draft,
    name: String(draft.name || "").trim(),
    secondaryColor: draft.secondaryColor || null,
    tags: tags.map((tag) => String(tag).trim()).filter(Boolean),
  };
}

/**
 * What the Approve button of a photo would do now. `excluded` holds the ids whose
 * tick was taken off, `drafts` the details as the cards show them.
 */
export function planApproval(jobs, { excluded = new Set(), drafts = {} } = {}) {
  const plan = { approve: [], cutOut: [], invalid: [], working: 0, needsCare: 0, excluded: 0 };
  for (const job of jobs) {
    const phase = cardPhase(job);
    if (phase === "working") { plan.working += 1; continue; }
    if (phase === "failed" || phase === "cleanup") { plan.needsCare += 1; continue; }
    if (excluded.has(job.id)) { plan.excluded += 1; continue; }
    if (draftProblem(drafts[job.id])) { plan.invalid.push(job.id); continue; }
    (phase === "garment" ? plan.approve : plan.cutOut).push(job.id);
  }
  plan.total = plan.approve.length + plan.cutOut.length;
  return plan;
}

const pieces = (count) => `${count} ${count === 1 ? "piece" : "pieces"}`;

/** The words on the Approve button. */
export function approvalLabel(plan) {
  const { approve, cutOut } = plan;
  if (approve.length && cutOut.length) return `Approve ${approve.length}, cut out ${cutOut.length}`;
  if (cutOut.length) return `Cut out ${pieces(cutOut.length)}`;
  if (approve.length) return `Approve ${pieces(approve.length)}`;
  return "Approve";
}

/** The short line beside the button: what the press leaves out, and why. */
export function approvalHint(plan) {
  const notes = [];
  if (plan.working) notes.push(plan.working === 1 ? "1 more joins when it is ready" : `${plan.working} more join when they are ready`);
  if (plan.invalid.length) notes.push(plan.invalid.length === 1 ? "1 needs a name or color" : `${plan.invalid.length} need a name or color`);
  if (plan.needsCare) notes.push(plan.needsCare === 1 ? "1 needs a look" : `${plan.needsCare} need a look`);
  if (!plan.total && !notes.length && plan.excluded) notes.push("Tick a piece to approve it");
  return notes.join(" · ");
}

/**
 * Runs the approval of every id, one after the other, and never stops at a failure.
 * `approveOne(id)` does the calls of one piece and resolves with whatever it learned
 * (the updated job, for a piece whose cutout just started). `onProgress` hears
 * `{ done, total, id }` before each piece and once more at the end.
 */
export async function runBulkApproval(ids, approveOne, { onProgress } = {}) {
  const outcome = { succeeded: [], failed: [] };
  const total = ids.length;
  for (const [index, id] of ids.entries()) {
    onProgress?.({ done: index, total, id });
    try {
      outcome.succeeded.push({ id, result: await approveOne(id) });
    } catch (error) {
      outcome.failed.push({ id, error: error?.message || String(error) || "Could not approve this piece." });
    }
  }
  onProgress?.({ done: total, total, id: null });
  return outcome;
}

/** The sentence a finished run announces. `cutOutIds` tells the started cutouts from the added pieces. */
export function outcomeMessage(outcome, cutOutIds = []) {
  const cutting = new Set(cutOutIds);
  const started = outcome.succeeded.filter(({ id }) => cutting.has(id)).length;
  const added = outcome.succeeded.length - started;
  const parts = [];
  if (added) parts.push(`${pieces(added)} added to your wardrobe`);
  if (started) parts.push(`${pieces(started)} being cut out`);
  let text = parts.join(", ");
  if (text) text = text.charAt(0).toUpperCase() + text.slice(1) + ".";
  if (outcome.failed.length) {
    const failed = outcome.failed.length === 1 ? "1 piece could not be approved: it stays here with its error." : `${outcome.failed.length} pieces could not be approved: they stay here with their errors.`;
    text = text ? `${text} ${failed}` : failed.charAt(0).toUpperCase() + failed.slice(1);
  }
  return { tone: outcome.failed.length ? "error" : "complete", text };
}

/**
 * The card that takes the focus when `removedId` leaves the list `ids`: the one that
 * moves into its place, else the one before it, else none.
 */
export function focusAfterRemoval(ids, removedId) {
  const index = ids.indexOf(removedId);
  if (index < 0) return null;
  const rest = ids.filter((id) => id !== removedId);
  return rest[index] ?? rest[index - 1] ?? null;
}
