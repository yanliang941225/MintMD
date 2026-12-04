import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./lib/katex-shim";
import "./styles/global.css";
import "./styles/app.css";
import "./styles/editor.css";
import "./styles/writing-themes.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
