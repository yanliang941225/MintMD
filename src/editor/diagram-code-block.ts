import { Node, mergeAttributes, nodeInputRule } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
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
      /** Optional figure height in px (charts). */
      height: {
        default: 0,
        parseHTML: (el: HTMLElement) =>
          Number(el.getAttribute("data-height") || 0) || 0,
        renderHTML: (attrs: Record<string, unknown>) => {
          const h = Number(attrs.height ?? 0);
          return h > 0 ? { "data-height": String(h) } : {};
        },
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
      const isBoard = /^(excalidraw|draw|whiteboard)$/i.test(lang);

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
      // Auto-height: a one-line snippet should not leave a 140px void.
      // Defer with rAF — ProseMirror attaches the node view to the document
      // asynchronously; measuring before that yields scrollHeight = 0.
      const resizeTextarea = () => {
        requestAnimationFrame(() => {
          codeArea.style.height = "auto";
          codeArea.style.height = `${codeArea.scrollHeight}px`;
        });
      };
      resizeTextarea();

      const figure = document.createElement("div");
      figure.className = "diagram-figure";
      // Charts get a fixed-height box to scale their canvas into; whiteboards
      // keep an auto-height box so the whole SVG is shown (no cropping).
      figure.classList.add(isBoard ? "is-board" : "is-chart");

      // Drag grip to resize charts (persisted on the node's height attr)
      const grip = document.createElement("div");
      grip.className = "diagram-resize-grip";
      grip.title = t("diagram.resizeHint");
      let resizeFrom = 0;
      let heightFrom = 0;
      grip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        grip.setPointerCapture(e.pointerId);
        resizeFrom = e.clientY;
        heightFrom = figure.getBoundingClientRect().height;
        figure.classList.add("is-resizing");
      });
      grip.addEventListener("pointermove", (e) => {
        if (!resizeFrom) return;
        const next = Math.max(120, Math.round(heightFrom + (e.clientY - resizeFrom)));
        figure.style.height = `${next}px`;
      });
      grip.addEventListener("pointerup", (e) => {
        if (!resizeFrom) return;
        resizeFrom = 0;
        figure.classList.remove("is-resizing");
        try {
          grip.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        const h = Math.round(figure.getBoundingClientRect().height);
        const pos = getPos();
        if (typeof pos === "number" && h > 0) {
          view.dispatch(
            view.state.tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              height: h,
            }),
          );
        }
      });

      const errorBox = document.createElement("div");
      errorBox.className = "diagram-error";

      let mode: "figure" | "edit" | "data" = isDiagram ? "figure" : "edit";
      let dispose: (() => void) | null = null;
      let cancelled = false;
      /** Source last rendered into the figure; drives external refreshes. */
      let lastRenderedSource = "";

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
        const source = codeArea.value;
        try {
          dispose?.();
          dispose = await renderer.render(figure, source, currentTheme());
          lastRenderedSource = source;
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
        grip.style.display = "none";
        errorBox.style.display = "none";
        dataPanel.style.display = "none";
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
        dataPanel.style.display = "none";
        figure.style.display = "";
        // The resize grip only makes sense under a rendered figure; boards
        // keep an auto-height box, so a fixed grip height would crop them.
        grip.style.display = isBoard ? "none" : "";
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
          const isEcharts = /^echarts/i.test(lang);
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
            if (isEcharts) {
              btn(t("diagram.editData"), t("diagram.editDataHint"), () => {
                showDataEditor();
              });
            }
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

      /** Form editor for charts — reads simple spec or full JSON. */
      const dataPanel = document.createElement("div");
      dataPanel.className = "diagram-data-panel";

      /** Best-effort: pull title / type / categories / values out of JSON. */
      const fromJson = (src: string) => {
        try {
          const opt = JSON.parse(src) as {
            title?: { text?: string };
            series?: {
              type?: string;
              name?: string;
              data?: (number | { name?: string; value?: number })[];
            }[];
            xAxis?: { data?: string[] };
          };
          const s = opt.series?.[0];
          const type = /pie/.test(s?.type ?? "")
            ? "pie"
            : /line/.test(s?.type ?? "")
              ? "line"
              : "bar";
          const title = opt.title?.text ?? "";
          const x = opt.xAxis?.data ?? [];
          if (type === "pie") {
            const pie = (s?.data ?? []) as { name?: string; value?: number }[];
            return {
              title,
              type: type as "pie",
              x,
              pie: pie.map((p) => ({ name: p.name ?? "", value: p.value ?? 0 })),
              series: [] as { name: string; data: number[] }[],
            };
          }
          const raw = (s?.data ?? []) as number[];
          return {
            title,
            type: type as "bar" | "line",
            x,
            pie: [] as { name: string; value: number }[],
            series: [{ name: s?.name ?? "数值", data: raw }],
          };
        } catch {
          return null;
        }
      };

      const showDataEditor = async () => {
        const { parseSimpleChart, isSimpleChartSpec } = await import(
          "../diagrams/renderers/echarts"
        );
        const src = codeArea.value;
        const spec = isSimpleChartSpec(src)
          ? parseSimpleChart(src)
          : (fromJson(src) ?? {
              title: "",
              type: "bar" as const,
              x: [],
              series: [] as { name: string; data: number[] }[],
              pie: [] as { name: string; value: number }[],
            });
        const yText =
          spec.type === "pie"
            ? (spec.pie ?? []).map((p) => `${p.name}=${p.value}`).join(",")
            : (spec.series[0]?.data ?? []).join(",");

        mode = "data";
        figure.style.display = "none";
        grip.style.display = "none";
        errorBox.style.display = "none";
        codeArea.style.display = "none";
        dataPanel.style.display = "flex";
        dataPanel.innerHTML = "";
        clearActions();

        const field = (label: string, value: string, ph = "") => {
          const wrap = document.createElement("label");
          wrap.className = "diagram-data-field";
          const span = document.createElement("span");
          span.textContent = label;
          const input = document.createElement("input");
          input.value = value;
          input.placeholder = ph;
          wrap.append(span, input);
          dataPanel.appendChild(wrap);
          return input;
        };
        const sel = document.createElement("label");
        sel.className = "diagram-data-field";
        sel.innerHTML = `<span>${t("diagram.dataType")}</span>`;
        const typeSel = document.createElement("select");
        for (const [v, label] of [
          ["bar", t("diagram.chartBar")],
          ["line", t("diagram.chartLine")],
          ["pie", t("diagram.chartPie")],
        ] as const) {
          const o = document.createElement("option");
          o.value = v;
          o.textContent = label;
          typeSel.appendChild(o);
        }
        typeSel.value = spec.type;
        sel.appendChild(typeSel);
        dataPanel.appendChild(sel);

        const titleIn = field(t("diagram.dataTitle"), spec.title ?? "", t("diagram.dataTitlePh"));
        const xIn = field(
          t("diagram.dataCategories"),
          spec.x.join(","),
          t("diagram.dataCategoriesPh"),
        );
        const yIn = field(
          t("diagram.dataValues"),
          yText,
          spec.type === "pie" ? t("diagram.dataValuesPiePh") : t("diagram.dataValuesPh"),
        );

        btn(t("diagram.apply"), t("diagram.applyHint"), async () => {
          const type = typeSel.value;
          const { parseSimpleChart, isSimpleChartSpec, simpleChartToOption } =
            await import("../diagrams/renderers/echarts");
          // The form is a shortcut — it writes full ECharts JSON so the
          // source stays the real, native option object for power users.
          const draft = [
            titleIn.value.trim() ? `title: ${titleIn.value.trim()}` : "",
            `type: ${type}`,
            type === "pie"
              ? `data: ${yIn.value.trim()}`
              : [`x: ${xIn.value.trim()}`, `y: ${yIn.value.trim()}`].join("\n"),
          ]
            .filter(Boolean)
            .join("\n");
          const spec = isSimpleChartSpec(draft)
            ? parseSimpleChart(draft)
            : parseSimpleChart("type: bar");
          codeArea.value = JSON.stringify(simpleChartToOption(spec), null, 2);
          commitSource();
          showFigureShell();
          void renderFigure().then(showFigureActions);
        });
        btn(t("diagram.showFigure"), t("diagram.showFigureHint"), () => {
          showFigureShell();
          void renderFigure().then(showFigureActions);
        });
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
        resizeTextarea();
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

      // Reading mode = pure preview: no tool bar, no resize grip, no
      // click-to-edit — just the rendered figure.
      const syncChrome = () => {
        const reading = useUi.getState().viewMode === "read";
        bar.style.display = reading ? "none" : "";
        if (reading) {
          grip.style.display = "none";
          figure.style.cursor = "default";
        } else if (isBoard) {
          figure.style.cursor = "pointer";
        }
      };
      syncChrome();
      const unsubscribeUi = useUi.subscribe(() => syncChrome());

      // A diagram at the very end of the doc leaves nowhere to click to
      // type — always keep an empty paragraph after it.
      const ensureTrailingParagraph = () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        const state = editor.state;
        const nodeAt = state.doc.nodeAt(pos);
        if (!nodeAt || nodeAt.type.name !== "codeBlock") return;
        const end = pos + nodeAt.nodeSize;
        if (end < state.doc.content.size) return; // something already follows
        const para = state.schema.nodes.paragraph.create();
        editor.view.dispatch(state.tr.insert(end, para).scrollIntoView());
      };

      // Initial layout — prefer the node attr, fall back to a `height:` line
      // in the source so the size survives markdown export/import.
      codeArea.value = node.textContent;
      resizeTextarea();
      const specHeight = Number(
        /height[:=]\s*(\d+)/i.exec(node.textContent)?.[1] ?? 0,
      );
      const initialHeight =
        Number((node.attrs as { height?: number }).height ?? 0) || specHeight;
      if (initialHeight > 0) figure.style.height = `${initialHeight}px`;
      if (isDiagram) {
        dom.append(bar, figure, grip, errorBox, dataPanel, codeArea);
        resizeTextarea(); // after insert — scrollHeight needs the element in the DOM
        showFigureShell();
        showFigureActions();
        void renderFigure();
      } else {
        dom.append(bar, codeArea);
        resizeTextarea(); // after insert — scrollHeight needs the element in the DOM
        showEdit();
      }
      // give the caret somewhere to land after the block
      window.setTimeout(ensureTrailingParagraph, 0);

      // Clicking the chrome selects the node so arrow keys move past it
      bar.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const pos = getPos();
        if (typeof pos !== "number") return;
        view.dispatch(
          view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)),
        );
      });

      return {
        dom,
        // The node view owns all interaction inside its DOM (textarea,
        // canvas, buttons) — keep those events away from ProseMirror so a
        // click in a chart never wedges the caret.
        ignoreMutation: () => true,
        update: (updated) => {
          if (updated.type.name !== "codeBlock") return false;
          const nextLang = (updated.attrs.language as string) || "text";
          const nextText = updated.textContent;
          if (codeArea.value !== nextText && document.activeElement !== codeArea) {
            codeArea.value = nextText;
            resizeTextarea();
          }
          if (!isBoard) {
            const nextHeight = Number((updated.attrs as { height?: number }).height ?? 0);
            if (nextHeight > 0 && figure.style.height !== `${nextHeight}px`) {
              figure.style.height = `${nextHeight}px`;
            }
          }
          // Diagram ⇄ plain-code switches rebuild the node view.
          const nowDiagram = isDiagramLanguage(nextLang);
          if (nowDiagram !== isDiagram) return false;
          if (nextLang !== lang) {
            langBadge.textContent = nextLang;
          }
          // An external save (e.g. board editor) refreshed the source while we
          // were in figure mode — re-render the preview instead of showing the
          // stale one.
          if (isDiagram && mode === "figure" && codeArea.value !== lastRenderedSource) {
            void renderFigure();
          }
          // the block may have become the last one (e.g. trailing para deleted)
          window.setTimeout(ensureTrailingParagraph, 0);
          return true;
        },
        destroy: () => {
          cancelled = true;
          themeObserver.disconnect();
          unsubscribeUi();
          dispose?.();
        },
        stopEvent: (event) => dom.contains(event.target as globalThis.Node),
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
