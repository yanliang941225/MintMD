import { getLocale, translate } from "../i18n";

/**
 * Dialog helpers. wry does NOT forward JS alert/confirm/prompt — inside
 * Tauri those silently return false/null — and the native plugin-dialog
 * confirm() renders OS-language buttons (Cancel/OK on an English macOS)
 * while our message is app-i18n'd. So both confirm and prompt are small
 * in-app overlays with translated buttons. window.* remains the
 * plain-browser fallback.
 */

export function confirmDlg(message: string, title?: string): Promise<boolean> {
  if (!("__TAURI_INTERNALS__" in window)) {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise((resolve) => {
    const done = (value: boolean) => {
      overlay.remove();
      resolve(value);
    };
    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;" +
      "align-items:center;justify-content:center;z-index:400";
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
    });
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        done(false);
      }
    });

    const box = document.createElement("div");
    box.style.cssText =
      "background:var(--bg-elevated,#fff);color:var(--fg,#111);border:1px solid var(--border,#e7e5e4);" +
      "border-radius:12px;padding:18px 20px;width:min(360px,90vw);" +
      "box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:14px";

    if (title) {
      const h = document.createElement("div");
      h.textContent = title;
      h.style.cssText = "font-weight:700;margin-bottom:8px";
      box.append(h);
    }

    const label = document.createElement("div");
    label.textContent = message;
    label.style.cssText = "line-height:1.5";

    const row = document.createElement("div");
    row.style.cssText =
      "display:flex;gap:8px;justify-content:flex-end;margin-top:16px";

    const mkBtn = (text: string, primary: boolean, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.style.cssText = primary
        ? "border:none;border-radius:8px;padding:7px 16px;font-size:13px;font-weight:650;" +
          "background:var(--accent,#10b981);color:#fff;cursor:pointer"
        : "border:1px solid var(--border,#d6d3d1);border-radius:8px;padding:7px 16px;" +
          "font-size:13px;background:transparent;color:var(--fg,#444);cursor:pointer";
      b.addEventListener("click", onClick);
      return b;
    };

    // Enter activates the focused button (OK focused by default, like native).
    const cancel = mkBtn(
      translate(getLocale(), "common.cancel"),
      false,
      () => done(false),
    );
    const ok = mkBtn(translate(getLocale(), "common.ok"), true, () =>
      done(true),
    );
    row.append(cancel, ok);
    box.append(label, row);
    overlay.append(box);
    document.body.append(overlay);

    ok.focus();
  });
}

/** Text prompt — Enter confirms, Esc cancels, click outside cancels. */
export function promptDlg(
  message: string,
  defaultText = "",
): Promise<string | null> {
  // Plain browser: the native prompt works there.
  if (!("__TAURI_INTERNALS__" in window)) {
    return Promise.resolve(window.prompt(message, defaultText));
  }
  return new Promise((resolve) => {
    const done = (value: string | null) => {
      overlay.remove();
      resolve(value);
    };
    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;" +
      "align-items:center;justify-content:center;z-index:400";
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(null);
    });

    const box = document.createElement("div");
    box.style.cssText =
      "background:var(--bg-elevated,#fff);color:var(--fg,#111);border:1px solid var(--border,#e7e5e4);" +
      "border-radius:12px;padding:18px 20px;width:min(360px,90vw);" +
      "box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:14px";

    const label = document.createElement("div");
    label.textContent = message;
    label.style.cssText = "font-weight:650;margin-bottom:10px";

    const input = document.createElement("input");
    input.value = defaultText;
    input.style.cssText =
      "width:100%;box-sizing:border-box;border:1px solid var(--border,#d6d3d1);" +
      "border-radius:8px;padding:8px 10px;font-size:14px;background:var(--bg,#fff);" +
      "color:var(--fg,#111);outline:none";

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end;margin-top:14px";

    const mkBtn = (text: string, primary: boolean, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.style.cssText = primary
        ? "border:none;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:650;" +
          "background:var(--accent,#10b981);color:#fff;cursor:pointer"
        : "border:1px solid var(--border,#d6d3d1);border-radius:8px;padding:7px 14px;" +
          "font-size:13px;background:transparent;color:var(--fg,#444);cursor:pointer";
      b.addEventListener("click", onClick);
      return b;
    };

    row.append(
      mkBtn(translate(getLocale(), "common.cancel"), false, () => done(null)),
      mkBtn(translate(getLocale(), "common.ok"), true, () => done(input.value)),
    );
    box.append(label, input, row);
    overlay.append(box);
    document.body.append(overlay);

    input.focus();
    input.select();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") done(input.value);
      if (e.key === "Escape") done(null);
    });
  });
}
