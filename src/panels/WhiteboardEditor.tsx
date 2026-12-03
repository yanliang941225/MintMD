import { useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";

/** Minimal shape of an Excalidraw scene we persist inside the diagram block. */
export interface WhiteboardScene {
  type: "excalidraw";
  version: 2;
  elements: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
}

export function parseScene(source: string): WhiteboardScene {
  try {
    const parsed = JSON.parse(source) as Partial<WhiteboardScene>;
    return {
      type: "excalidraw",
      version: 2,
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      appState: parsed.appState ?? {},
      files: parsed.files ?? {},
    };
  } catch {
    return { type: "excalidraw", version: 2, elements: [], appState: {}, files: {} };
  }
}

export function serializeScene(scene: WhiteboardScene): string {
  return JSON.stringify(scene);
}

export interface WhiteboardEditorProps {
  /** Current scene JSON (string). */
  value: string;
  onSave: (sceneJson: string) => void;
  onClose: () => void;
}

/** Full-screen-ish modal hosting the Excalidraw canvas. */
export function WhiteboardEditor({ value, onSave, onClose }: WhiteboardEditorProps) {
  const { t } = useI18n();
  const scene = useMemo(() => parseScene(value), [value]);
  const [dirty, setDirty] = useState(false);
  const latest = useRef<WhiteboardScene>(scene);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal whiteboard-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            <Icon name="draw" size={18} /> {t("whiteboard.title")}
          </h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="whiteboard-stage">
          <Excalidraw
            initialData={{
              elements: scene.elements as never,
              appState: {
                ...(scene.appState ?? {}),
                viewBackgroundColor: "#ffffff",
              },
              files: (scene.files ?? {}) as never,
            }}
            onChange={(elements, appState, files) => {
              latest.current = {
                type: "excalidraw",
                version: 2,
                elements: elements as unknown[],
                appState: appState as unknown as Record<string, unknown>,
                files: files as unknown as Record<string, unknown>,
              };
              setDirty(true);
            }}
            UIOptions={{
              canvasActions: { toggleTheme: true },
            }}
          />
        </div>

        <div className="ie-footer">
          <span className="about-text">
            {t("whiteboard.hint")}
            {dirty ? ` · ${t("whiteboard.unsaved")}` : ""}
          </span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("imgEditor.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                onSave(serializeScene(latest.current));
                onClose();
              }}
            >
              {t("imgEditor.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Render a scene to SVG string (used by the in-document preview). */
export async function sceneToSvg(scene: WhiteboardScene): Promise<string> {
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svg = await exportToSvg({
    elements: scene.elements as never,
    files: (scene.files ?? {}) as never,
    appState: {
      exportBackground: true,
      viewBackgroundColor: "#ffffff",
      ...(scene.appState ?? {}),
    } as never,
  });
  svg.setAttribute("width", "100%");
  svg.removeAttribute("height");
  svg.style.maxWidth = "100%";
  svg.style.height = "auto";
  return svg.outerHTML;
}
