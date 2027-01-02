import assert from "node:assert/strict";
import test from "node:test";
import {
  approvalHint, approvalLabel, cardImage, cardPhase, draftProblem, focusAfterRemoval,
  groupJobsByPhoto, metadataFromDraft, outcomeMessage, planApproval, runBulkApproval,
} from "../src/import-review.js";

const job = (id, { photo = "/api/archive/assets/originals/a.jpg", crop = "approved", garment = "review", failedAssetUrl, error } = {}) => ({
  id,
  originalAssetUrl: photo,
  error,
  stages: {
    crop: { status: crop, assetUrl: `/api/import/assets/${id}/crop.png` },
    garment: { status: garment, assetUrl: garment === "review" ? `/api/import/assets/${id}/garment.png` : null, failedAssetUrl, error: garment === "failed" ? "The model said no" : null },
  },
});
const draft = (name = "Plum merino crewneck", color = "#7d6a8a") => ({ name, part: "upperbody", color, secondaryColor: "", tags: "cotton, weekend" });

test("pieces are grouped by the photo they were found in, in order of first appearance", () => {
  const jobs = [job("a1"), job("b1", { photo: "/b.jpg" }), job("a2"), { id: "old", stages: {} }];
  const groups = groupJobsByPhoto(jobs);
  assert.deepEqual(groups.map((group) => group.jobs.map(({ id }) => id)), [["a1", "a2"], ["b1"], ["old"]]);
  assert.equal(groups[2].key, "job:old", "a job without its photo stands alone");
  assert.equal(groups[2].originalAssetUrl, null);
});

test("a card's phase follows the stages of its job", () => {
  assert.equal(cardPhase(job("x")), "garment");
  assert.equal(cardPhase(job("x", { crop: "review", garment: "pending" })), "crop");
  assert.equal(cardPhase(job("x", { garment: "processing" })), "working");
  assert.equal(cardPhase(job("x", { garment: "queued" })), "working");
  assert.equal(cardPhase(job("x", { garment: "failed" })), "failed");
  assert.equal(cardPhase(job("x", { garment: "failed", failedAssetUrl: "/f.png" })), "cleanup");
  assert.equal(cardPhase(job("x", { garment: "pending", error: "boom" })), "failed");
});

test("a card shows the cutout once there is one, the crop before it", () => {
  assert.match(cardImage(job("x")), /garment\.png$/);
  assert.match(cardImage(job("x", { crop: "review", garment: "pending" })), /crop\.png$/);
  assert.equal(cardImage(job("x", { garment: "failed", failedAssetUrl: "/f.png" })), "/f.png");
});

test("a draft needs a name and six-digit colors", () => {
  assert.equal(draftProblem(draft()), null);
  assert.equal(draftProblem(draft("   ")), "Add a name");
  assert.equal(draftProblem(draft("Coat", "#abc")), "Pick a color");
  assert.equal(draftProblem({ ...draft(), secondaryColor: "navy" }), "Fix the second color");
  assert.equal(draftProblem(undefined), "Missing details");
});

test("the saved metadata turns typed tags into a list and an empty second color into none", () => {
  assert.deepEqual(metadataFromDraft({ ...draft("  Coat "), tags: " wool, , winter " }), { name: "Coat", part: "upperbody", color: "#7d6a8a", secondaryColor: null, tags: ["wool", "winter"] });
  assert.deepEqual(metadataFromDraft({ ...draft(), tags: ["a", " b "] }).tags, ["a", "b"]);
});

test("the plan approves ready cutouts, cuts out found pieces and leaves out the rest", () => {
  const jobs = [job("ready"), job("found", { crop: "review", garment: "pending" }), job("off"), job("nameless"), job("busy", { garment: "processing" }), job("broken", { garment: "failed" })];
  const drafts = { ready: draft(), found: draft("Coat"), off: draft("Jeans"), nameless: draft(""), busy: draft(), broken: draft() };
  const plan = planApproval(jobs, { excluded: new Set(["off"]), drafts });
  assert.deepEqual(plan.approve, ["ready"]);
  assert.deepEqual(plan.cutOut, ["found"]);
  assert.deepEqual(plan.invalid, ["nameless"]);
  assert.equal(plan.total, 2);
  assert.equal(plan.working, 1);
  assert.equal(plan.needsCare, 1);
  assert.equal(plan.excluded, 1);
  assert.equal(approvalLabel(plan), "Approve 1, cut out 1");
  assert.equal(approvalHint(plan), "1 more joins when it is ready · 1 needs a name or color · 1 needs a look");
});

test("the button says what one press does", () => {
  assert.equal(approvalLabel({ approve: ["a", "b"], cutOut: [] }), "Approve 2 pieces");
  assert.equal(approvalLabel({ approve: ["a"], cutOut: [] }), "Approve 1 piece");
  assert.equal(approvalLabel({ approve: [], cutOut: ["a", "b", "c"] }), "Cut out 3 pieces");
  assert.equal(approvalLabel({ approve: [], cutOut: [] }), "Approve");
  const none = planApproval([job("a")], { excluded: new Set(["a"]), drafts: { a: draft() } });
  assert.equal(approvalHint(none), "Tick a piece to approve it");
  const waiting = planApproval([job("a", { garment: "processing" }), job("b", { garment: "queued" })], { drafts: {} });
  assert.equal(approvalHint(waiting), "2 more join when they are ready");
});

test("a bulk approval runs one piece at a time and never stops at a failure", async () => {
  const calls = [];
  const progress = [];
  const outcome = await runBulkApproval(["a", "b", "c"], async (id) => {
    calls.push(id);
    if (id === "b") throw new Error("Catalog busy");
    return { cutOut: id === "c" };
  }, { onProgress: (step) => progress.push(step) });
  assert.deepEqual(calls, ["a", "b", "c"], "c is still approved after b failed");
  assert.deepEqual(outcome.succeeded, [{ id: "a", result: { cutOut: false } }, { id: "c", result: { cutOut: true } }]);
  assert.deepEqual(outcome.failed, [{ id: "b", error: "Catalog busy" }]);
  assert.deepEqual(progress, [{ done: 0, total: 3, id: "a" }, { done: 1, total: 3, id: "b" }, { done: 2, total: 3, id: "c" }, { done: 3, total: 3, id: null }]);
});

test("the pieces never overlap: the next call starts when the previous one is done", async () => {
  let running = 0;
  let most = 0;
  await runBulkApproval(["a", "b", "c"], async () => {
    running += 1; most = Math.max(most, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running -= 1;
  });
  assert.equal(most, 1);
});

test("the outcome sentence counts added pieces, started cutouts and failures", () => {
  assert.deepEqual(outcomeMessage({ succeeded: [{ id: "a" }, { id: "b" }], failed: [] }), { tone: "complete", text: "2 pieces added to your wardrobe." });
  assert.deepEqual(outcomeMessage({ succeeded: [{ id: "a" }, { id: "c" }], failed: [] }, ["c"]), { tone: "complete", text: "1 piece added to your wardrobe, 1 piece being cut out." });
  assert.deepEqual(outcomeMessage({ succeeded: [{ id: "a" }], failed: [{ id: "b", error: "x" }] }), { tone: "error", text: "1 piece added to your wardrobe. 1 piece could not be approved: it stays here with its error." });
  assert.deepEqual(outcomeMessage({ succeeded: [], failed: [{ id: "a" }, { id: "b" }] }), { tone: "error", text: "2 pieces could not be approved: they stay here with their errors." });
});

test("after a removal the focus goes to the card that takes its place, else the one before", () => {
  assert.equal(focusAfterRemoval(["a", "b", "c"], "b"), "c");
  assert.equal(focusAfterRemoval(["a", "b", "c"], "c"), "b");
  assert.equal(focusAfterRemoval(["a"], "a"), null);
  assert.equal(focusAfterRemoval(["a"], "z"), null);
});
