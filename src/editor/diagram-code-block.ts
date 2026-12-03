import { Node, mergeAttributes, nodeInputRule } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import {
  getDiagramRenderer,
  isDiagramLanguage,
  installBuiltinDiagrams,
  type DiagramTheme,
} from "../diagrams";
import { t } from "../i18n";
import { useUi } from "../stores/ui";
import { emitWhiteboardEdit } from "./whiteboard-bus";

export interface DiagramCodeBlockOptions {
  HTMLAttributes: Record<string, unknown>;
}

function currentTheme(): DiagramTheme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

/**
 * Code block that renders diagram languages (mermaid / echarts / dot / …)
 * as figures. Non-diagram languages fall back to a plain code view.
 *
 * Interaction: rendered by default; 「编辑源码」 switches to a textarea;
 * 「显示图形」 re-renders. Copy / delete are always available.
 */
export const DiagramCodeBlock = Node.create<DiagramCodeBlockOptions>({
  name: "codeBlock",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,

  addOptions() {
    return { HTMLAttributes: {} };
  },

  addAttributes() {
    return {
      language: {
        default: "text",
        parseHTML: (el: HTMLElement) =>
          el.getAttribute("data-language") ||
          (el.querySelector("code")?.className ?? "").replace(/language-/, "") ||
          "text",
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-language": attrs.language ?? "text",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "pre", preserveWhitespace: "full" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const lang = (node.attrs.language as string) || "text";
    return [
      "pre",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-language": lang,
        class: isDiagramLanguage(lang) ? "md-diagram-block" : "md-code-block",
      }),
      ["code", { class: `language-${lang}` }, 0],
    ];
  },

  addInputRules() {
    return [
      nodeInputRule({
        find: /^```([a-z0-9_-]+)?[\s\n]$/,
        type: this.type,
        getAttributes: (match) => ({ language: match[1] || "text" }),
      }),
    ];
  },

  addProseMirrorPlugins() {
    // Theme changes re-render diagram blocks via a document-level observer
    // installed in the node view. This plugin only exposes the key.
    return [new Plugin({ key: new PluginKey("mintDiagramCodeBlock") })];
  },

  addNodeView() {
    return ({ node, view, editor, getPos }) => {
      installBuiltinDiagrams();
      const lang = (node.attrs.language as string) || "text";
      const renderer = getDiagramLanguageSafe(lang);
      const isDiagram = renderer !== null;

      const dom = document.createElement("div");
      dom.className = isDiagram
        ? "diagram-node md-diagram-block"
        : "diagram-node md-code-block";

      const bar = document.createElement("div");
      bar.className = "diagram-bar";
      const langBadge = document.createElement("span");
      langBadge.className = "diagram-lang";
      langBadge.textContent = lang;
      bar.appendChild(langBadge);

      const actions = document.createElement("div");
      actions.className = "diagram-actions";
      bar.appendChild(actions);

      const body = document.createElement("div");
      body.className = "diagram-body";

      const codeArea = document.createElement("textarea");
      codeArea.className = "diagram-source";
      codeArea.spellcheck = false;
      codeArea.value = node.textContent;

      const figure = document.createElement("div");
      figure.className = "diagram-figure";

      const errorBox = document.createElement("div");
      errorBox.className = "diagram-error";

      let mode: "figure" | "edit" = isDiagram ? "figure" : "edit";
      let dispose: (() => void) | null = null;
      let cancelled = false;

      const btn = (label: string, title: string, onClick: () => void) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "diagram-btn";
        b.textContent = label;
        b.title = title;
        b.addEventListener("mousedown", (e) => e.preventDefault());
        b.addEventListener("click", onClick);
        actions.appendChild(b);
        return b;
      };

      const clearActions = () => {
        actions.innerHTML = "";
      };

      const renderFigure = async () => {
        if (!renderer || cancelled) return;
        errorBox.style.display = "none";
        figure.innerHTML = "";
        figure.classList.add("is-loading");
        try {
          dispose?.();
          dispose = await renderer.render(figure, codeArea.value, currentTheme());
        } catch (e) {
          errorBox.textContent = String(
            e instanceof Error ? e.message : e,
          );
          errorBox.style.display = "";
        } finally {
          figure.classList.remove("is-loading");
        }
      };

      const showEdit = () => {
        mode = "edit";
        dispose?.();
        dispose = null;
        figure.style.display = "none";
        errorBox.style.display = "none";
        codeArea.style.display = "";
        codeArea.focus();
        clearActions();
        if (isDiagram) {
          btn(t("diagram.showFigure"), t("diagram.showFigureHint"), () => {
            commitSource();
            void renderFigure().then(showFigureActions);
            showFigureShell();
          });
        }
        btn(t("diagram.copy"), t("diagram.copyHint"), () => {
          void navigator.clipboard.writeText(codeArea.value);
        });
        btn(t("diagram.delete"), t("diagram.deleteHint"), removeSelf);
      };

      const showFigureShell = () => {
        mode = "figure";
        codeArea.style.display = "none";
        figure.style.display = "";
      };

      const showFigureActions = () => {
        clearActions();
        if (isDiagram) {
          btn(t("diagram.aiEdit"), t("diagram.aiEditHint"), () => {
            useUi.getState().setDiagramAiContext({
              language: lang,
              source: codeArea.value,
            });
          });
          const isBoard = /^(excalidraw|draw|whiteboard)$/i.test(lang);
          if (isBoard) {
            btn(t("whiteboard.edit"), t("whiteboard.editHint"), () => {
              const pos = getPos();
              emitWhiteboardEdit({
                language: lang,
                source: codeArea.value,
                pos: typeof pos === "number" ? pos : -1,
                mode: "replace",
              });
            });
          } else {
            btn(t("diagram.editSource"), t("diagram.editSourceHint"), () => {
              showEdit();
            });
          }
          btn(t("diagram.copy"), t("diagram.copyHint"), () => {
            void navigator.clipboard.writeText(codeArea.value);
          });
        }
        btn(t("diagram.delete"), t("diagram.deleteHint"), removeSelf);
      };

      const commitSource = () => {
        const text = codeArea.value;
        if (text === node.textContent) return;
        const pos = getPos();
        if (typeof pos !== "number") return;
        const tr = editor.state.tr.insertText(
          text,
          pos + 1,
          pos + node.nodeSize - 1,
        );
        editor.view.dispatch(tr);
      };

      const removeSelf = () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        editor.view.dispatch(
          editor.state.tr.delete(pos, pos + node.nodeSize).scrollIntoView(),
        );
      };

      codeArea.addEventListener("blur", () => {
        commitSource();
        if (isDiagram && mode === "edit") {
          // stay in edit mode until the user clicks 显示图形
        }
      });

      codeArea.addEventListener("input", () => {
        commitSource();
      });

      // Language badge click → quick switch among diagram types
      if (isDiagram) {
        langBadge.style.cursor = "pointer";
        langBadge.title = t("diagram.langSwitchHint");
        langBadge.addEventListener("click", () => {
          const kinds = [
            ["mermaid", "mermaid"],
            ["echarts", "echarts"],
            ["dot", "graphviz"],
            ["markmap", "mindmap"],
            ["wavedrom", "wavedrom"],
            ["plantuml", "plantuml"],
          ] as const;
          const labels = kinds.map(([l]) => l).join(" / ");
          const next = window.prompt(t("prompt.diagramLang", { langs: labels }), lang);
          if (!next) return;
          const pos = getPos();
          if (typeof pos === "number") {
            view.dispatch(
              view.state.tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                language: next,
              }),
            );
          }
        });
      }

      // Theme observer: re-render when light/dark flips
      const themeObserver = new MutationObserver(() => {
        if (isDiagram && mode === "figure") void renderFigure();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      // Clicking the rendered board re-opens the visual editor
      const isBoard = /^(excalidraw|draw|whiteboard)$/i.test(lang);
      if (isBoard) {
        figure.style.cursor = "pointer";
        figure.title = t("whiteboard.clickEdit");
        figure.addEventListener("click", () => {
          const pos = getPos();
          emitWhiteboardEdit({
            language: lang,
            source: codeArea.value,
            pos: typeof pos === "number" ? pos : -1,
            mode: "replace",
          });
        });
      }

      // Initial layout
      codeArea.value = node.textContent;
      if (isDiagram) {
        dom.append(bar, figure, errorBox, codeArea);
        showFigureShell();
        showFigureActions();
        void renderFigure();
      } else {
        dom.append(bar, codeArea);
        showEdit();
      }

      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== "codeBlock") return false;
          const nextLang = (updated.attrs.language as string) || "text";
          const nextText = updated.textContent;
          if (codeArea.value !== nextText && document.activeElement !== codeArea) {
            codeArea.value = nextText;
          }
          // Diagram ⇄ plain-code switches rebuild the node view.
          const nowDiagram = isDiagramLanguage(nextLang);
          if (nowDiagram !== isDiagram) return false;
          if (nextLang !== lang) {
            langBadge.textContent = nextLang;
          }
          return true;
        },
        destroy: () => {
          cancelled = true;
          themeObserver.disconnect();
          dispose?.();
        },
        stopEvent: (event) => {
          return (
            mode === "edit" &&
            (event.target === codeArea ||
              codeArea.contains(event.target as globalThis.Node))
          );
        },
      };
    };
  },
});

function getDiagramLanguageSafe(lang: string) {
  try {
    installBuiltinDiagrams();
    return getDiagramRenderer(lang);
  } catch {
    return null;
  }
}
