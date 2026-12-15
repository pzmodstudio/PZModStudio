import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AskHost } from "./components/common/ask";
import "./index.css";
import "./i18n";
import { UI_MODE_EVENT, readUiMode } from "./utils/uiMode";
import { watchModeAttributes } from "./utils/devMode";
import { applyAppearance, readAppearance } from "./theme/appearance";
import { watchMotion } from "./theme/motion";
import { installSoundTriggers } from "./services/soundTriggers";
import { installMusic } from "./services/music";
import { installClickRipple } from "./services/clickRipple";

// Simple or Complete is decided before anything else writes a preference: a new install is told
// from one that was used before by what is already kept.
readUiMode();
applyAppearance(readAppearance());
// "Fewer effects" and Windows' reduce-motion stop the same animations (data-motion).
watchMotion();
// html[data-mode="simple|complete"] and html[data-dev="true"]: the view and Dev, for kits to draw by.
watchModeAttributes(document.documentElement, () => readUiMode(), UI_MODE_EVENT);
installSoundTriggers();
installMusic();
installClickRipple();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
    {/* The app's own confirm / alert / prompt (components/common/ask.tsx). */}
    <AskHost />
  </React.StrictMode>,
);
