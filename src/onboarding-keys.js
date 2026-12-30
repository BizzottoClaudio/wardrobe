// Where the setup wizard keeps its place across a reload.
export const DISMISS_KEY = "open-wardrobe-onboarding-dismissed-v1";
export const RESUME_KEY = "open-wardrobe-onboarding-resume-v1";
// Set to the provider being switched to. Switching rewrites .env, Vite restarts
// and the page reloads under you, so App reopens Settings when it finds this and
// the provider picker reads it back to confirm the switch landed.
export const SWITCHED_KEY = "open-wardrobe-provider-switched-v1";
