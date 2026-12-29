import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AskHost } from "./components/common/ask";
import { RootErrorBoundary } from "./components/common/RootErrorBoundary";
import { installCrashGuard } from "./services/crashGuard";
import { reportBackendError } from "./services/tauri";
import "./index.css";
import "./theme/workspace.css";
import i18n, { i18nReady } from "./i18n";
import { invoke, isTauri } from '@tauri-apps/api/core';
import { protectionWords } from './components/builds/protection';
import { UI_MODE_EVENT, readUiMode } from "./utils/uiMode";
import { watchModeAttributes } from "./utils/devMode";
import { applyAppearance, readAppearance } from "./theme/appearance";
import { watchMotion } from "./theme/motion";
import { installSoundTriggers } from "./services/soundTriggers";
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
installClickRipple();
installCrashGuard(window, reportBackendError);

const recovery = isTauri() ? invoke<string|null>('storage_recovery_cmd').catch(()=>'invalid') : Promise.resolve(null);
void Promise.all([i18nReady,recovery]).then(([,problem]) => {
  const w=protectionWords(i18n.language);
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <RootErrorBoundary>
        {problem ? <main role="alert" className="mx-auto mt-20 max-w-xl p-5 space-y-4 text-ink-1 bg-surface-base">
          <h1 className="font-bold text-xl">PZ Mod Studio · {w.storage}</h1>
          <p>{w.recovery(problem)}</p>
          <button type="button" className="pz-btn pz-btn-primary pz-go-s" data-tone="go" onClick={()=>void invoke('studio_home_restart_cmd')}>{i18n.t('studioHome.restart')}</button>
        </main> : <><App /><AskHost /></>}
      </RootErrorBoundary>
    </React.StrictMode>,
  );
});
