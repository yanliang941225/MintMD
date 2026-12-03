export type DiagramTheme = "light" | "dark";

export interface DiagramRenderer {
  /** Stable id, also used as the primary code-fence language. */
  id: string;
  /** Menu / toolbar label (Chinese). */
  label: string;
  /** Code-fence languages that activate this renderer. */
  languages: string[];
  /** Default source inserted from the toolbar. */
  template: string;
  /**
   * Render `source` into `container`. Returns a dispose function.
   * May throw — callers surface the message to the user.
   */
  render(
    container: HTMLElement,
    source: string,
    theme: DiagramTheme,
  ): Promise<() => void>;
}

export interface DiagramInsertItem {
  id: string;
  label: string;
  language: string;
  template: string;
}
