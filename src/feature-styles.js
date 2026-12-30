// The stylesheets of every view, in cascade order. Views load in their own
// chunks (src/deferred.jsx), but a stylesheet that arrived with one would come
// after styles.css and win ties it must lose: they all stay in the first one.
import "./import-flow.css";
import "./color-profile.css";
import "./prototypes/picker.css";
import "./prototypes/mirror/proto-mirror.css";
import "./mirror.css";
import "./inspo.css";
import "./wishlist.css";
import "./outfits.css";
import "./suggestions.css";
import "./components/confirm-dialog.css";
import "./components/piece-picker.css";
import "./cheat-sheets.css";
import "./overview.css";
import "./declutter.css";
import "./components/mobile-chrome.css";
import "./onboarding.css";
import "./local-backup.css";
import "./settings-modal.css";
