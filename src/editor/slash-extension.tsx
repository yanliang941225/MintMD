import { Extension, type Editor, type Range } from "@tiptap/core";
import { Suggestion, type SuggestionOptions } from "@tiptap/suggestion";
import { createRoot, type Root } from "react-dom/client";
import { createRef } from "react";
import { SlashMenu, type SlashMenuHandle } from "./SlashMenu";
import { filterSlashCommands, type SlashCommand } from "./slash-commands";

/** i18n is read via the imperative `t` inside SlashMenu; we just mount it. */

type RenderProps = {
  editor: Editor;
  clientRect: () => DOMRect | null;
  query: string;
  command: (cmd: SlashCommand) => void;
  range: Range;
};

/**
 * `/` command palette (Yuque / Notion style).
 * Typing `/` opens a picker; typing after it filters; Enter inserts.
 */
export const SlashCommands = Extension.create({
  name: "slashCommands",

  addProseMirrorPlugins() {
    const extension = this;

    return [
      Suggestion<SlashCommand>({
        editor: this.editor as Editor,
        char: "/",
        allowSpaces: true,
        startOfLine: false,

        items: ({ query }: { query: string }) => filterSlashCommands(query).slice(0, 12),

        command: ({ editor: ed, range, props }: {
          editor: Editor;
          range: Range;
          props: SlashCommand;
        }) => {
          // delete the "/query" text then run the command
          props.run(ed, range);
        },

        render: () => {
          let root: Root | null = null;
          let wrapper: HTMLElement | null = null;
          let handleRef = createRef<SlashMenuHandle>();
          let lastQuery = "";

          const mount = (props: RenderProps) => {
            const rect = props.clientRect();
            if (!wrapper) {
              wrapper = document.createElement("div");
              wrapper.className = "slash-menu-root";
              document.body.appendChild(wrapper);
              root = createRoot(wrapper);
            }
            handleRef = createRef<SlashMenuHandle>();
            root?.render(
              <SlashMenu
                ref={handleRef}
                query={props.query}
                rect={rect}
                command={(cmd) => props.command(cmd)}
              />,
            );
            lastQuery = props.query;
          };

          return {
            onStart: (props: unknown) => {
              mount(props as RenderProps);
            },
            onUpdate: (props: unknown) => {
              mount(props as RenderProps);
            },
            onKeyDown: ({ event }: { event: KeyboardEvent }) => {
              return handleRef.current?.onKeyDown(event) ?? false;
            },
            onExit: () => {
              root?.unmount();
              wrapper?.remove();
              root = null;
              wrapper = null;
              void lastQuery;
              void extension;
            },
          };
        },
      } as unknown as SuggestionOptions<SlashCommand>),
    ];
  },
});
