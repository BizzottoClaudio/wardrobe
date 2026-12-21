// S11: the shadcn components switch to their phone layout at the app's one
// breakpoint (860px, PHONE_QUERY), not at shadcn's 768px. Re-exported under
// the name the CLI's components import, so `shadcn add sidebar --overwrite`
// keeps working without touching this file.
export { useIsPhone as useIsMobile } from "./useIsPhone.js"
