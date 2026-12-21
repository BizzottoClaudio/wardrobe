/**
 * The Gemini TEST/PROD mode at a glance: "T" or "P", a warning tone when the
 * key of the current mode is missing. Null for every other provider.
 *
 * A developer setting, findable but quiet: a small dot on the Settings entry
 * (the sidebar on desktop, the gear of the phone header) and on the AI tab,
 * nothing more. The actual switch lives in the AI tab of Settings — see
 * AiModeToggle in onboarding.jsx.
 */
export function aiModeBadge(setup) {
  if (!setup || setup.provider !== "gemini") return null;
  const missingKey = setup.mode === "test" ? !setup.hasTestKey : !setup.hasProdKey;
  return {
    letter: setup.mode === "prod" ? "P" : "T",
    warning: missingKey,
    title: `Gemini: ${setup.mode === "prod" ? "Prod" : "Test"}${missingKey ? " (key missing)" : ""}`,
  };
}

/** The legacy badge, for the AI tab of Settings and the phone header's gear. */
export function AiModeBadge({ setup }) {
  const badge = aiModeBadge(setup);
  if (!badge) return null;
  return (
    <span
      className={`setup-trigger__badge${badge.warning ? " is-warning" : ""}`}
      aria-hidden="true"
      title={badge.title}
    >
      {badge.letter}
    </span>
  );
}
