import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./lib/katex-shim";
import "./styles/global.css";
import "./styles/app.css";
import "./styles/editor.css";
import "./styles/writing-themes.css";

// Dev-only handle for debugging + Playwright smoke tests (not in production builds).
if (import.meta.env.DEV) {
  void Promise.all([import("./stores/workspace"), import("./lib/versions")]).then(
    ([ws, versions]) => {
      (window as unknown as { __mintmd?: unknown }).__mintmd = {
        useWorkspace: ws.useWorkspace,
        createSnapshot: versions.createSnapshot,
        docKeyFor: versions.docKeyFor,
        listVersions: versions.listVersions,
      };
    },
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
