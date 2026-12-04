import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { Icon } from "../ui/Icon";
import { useI18n, type MessageKey } from "../i18n";
import { filterSlashCommands, type SlashCommand } from "./slash-commands";

export interface SlashMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

export interface SlashMenuProps {
  query: string;
  command: (cmd: SlashCommand) => void;
  /** Viewport rect of the `/` trigger for positioning. */
  rect: DOMRect | null;
}

/** Floating picker shown when the user types `/` in the editor. */
export const SlashMenu = forwardRef<SlashMenuHandle, SlashMenuProps>(
  function SlashMenu({ query, command, rect }, ref) {
    const { t } = useI18n();
    const [index, setIndex] = useState(0);
    const listRef = useRef<HTMLDivElement>(null);
    const items = filterSlashCommands(query);

    useEffect(() => {
      setIndex(0);
    }, [query]);

    useEffect(() => {
      const el = listRef.current?.querySelector<HTMLElement>(".slash-item.is-active");
      el?.scrollIntoView({ block: "nearest" });
    }, [index]);

    useImperativeHandle(ref, () => ({
      onKeyDown(event: KeyboardEvent) {
        if (event.key === "ArrowUp") {
          setIndex((i) => (i + items.length - 1) % items.length);
          return true;
        }
        if (event.key === "ArrowDown") {
          setIndex((i) => (i + 1) % items.length);
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          const item = items[index];
          if (item) {
            command(item);
            return true;
          }
          return false;
        }
        return false;
      },
    }));

    if (!rect) return null;

    // Keep the menu on-screen
    const menuHeight = 320;
    const below = window.innerHeight - rect.bottom > menuHeight;
    const top = below ? rect.bottom + 6 : Math.max(8, rect.top - menuHeight - 6);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - 280);

    return (
      <div
        ref={listRef}
        className="slash-menu"
        style={{ top, left, position: "fixed" }}
      >
        {items.length === 0 && (
          <div className="slash-empty">{t("slash.noResults")}</div>
        )}
        <div className="slash-scroll">
          {items.map((item, i) => {
            // group header when the group changes
            const prev = items[i - 1];
            const showGroup = !prev || prev.groupKey !== item.groupKey;
            return (
              <div key={item.id}>
                {showGroup && (
                  <div className="slash-group">
                    <span>{t(item.groupKey as MessageKey)}</span>
                  </div>
                )}
                <button
                  type="button"
                  className={`slash-item${i === index ? " is-active" : ""}`}
                  onMouseEnter={() => setIndex(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    command(item);
                  }}
                >
                  <span className="slash-icon">
                    {item.badge ? (
                      <b className="slash-badge">{item.badge}</b>
                    ) : (
                      <Icon name={item.icon} size={15} />
                    )}
                  </span>
                  <span className="slash-text">
                    <span className="slash-title">
                      {t(item.titleKey as MessageKey)}
                    </span>
                    <span className="slash-hint">
                      {t(item.hintKey as MessageKey)}
                    </span>
                  </span>
                  {i === index && <span className="slash-kbd">↵</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="slash-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {t("slash.navigate")}
          </span>
          <span>
            <kbd>↵</kbd> {t("slash.confirm")}
          </span>
          <span>
            <kbd>Esc</kbd> {t("slash.dismiss")}
          </span>
        </div>
      </div>
    );
  },
);
