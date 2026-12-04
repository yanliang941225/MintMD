declare module "plantuml-encoder" {
  export function encode(text: string): string;
  export function decode(encoded: string): string;
  const _default: { encode: (text: string) => string; decode: (e: string) => string };
  export default _default;
}

declare module "wavedrom" {
  export function renderWaveForm(
    id: number,
    source: unknown,
    skinName?: string,
  ): { svg?: unknown };
  export function renderWaveElement(
    id: number,
    source: unknown,
    outputElement: HTMLElement,
    waveSkin: unknown,
    notFirstSignal?: boolean,
    notFirstAssign?: boolean,
  ): void;
  const _default: {
    renderWaveForm: (
      id: number,
      source: unknown,
      skinName?: string,
    ) => { svg?: unknown };
    renderWaveElement: (
      id: number,
      source: unknown,
      outputElement: HTMLElement,
      waveSkin: unknown,
    ) => void;
  };
  export default _default;
}

declare module "wavedrom/skins/default.js" {
  const skin: { default: unknown };
  export = skin;
}

declare module "wavedrom/skins/dark.js" {
  const skin: { dark: unknown };
  export = skin;
}


declare module "turndown" {
  interface Rule {
    filter: string | ((node: HTMLElement | Node) => boolean);
    replacement: (content: string, node: HTMLElement | Node, options?: unknown) => string;
  }
  interface Options {
    headingStyle?: "setext" | "atx";
    hr?: string;
    bulletListMarker?: "-" | "+" | "*";
    codeBlockStyle?: "indented" | "fenced";
    emDelimiter?: "_" | "*";
    strongDelimiter?: "__" | "**";
  }
  class TurndownService {
    constructor(options?: Options);
    addRule(name: string, rule: Rule): this;
    turndown(html: string | HTMLElement | Node): string;
  }
  export default TurndownService;
}


declare module "mammoth" {
  const mammoth: {
    convertToHtml: (
      input: { arrayBuffer: ArrayBuffer },
      options?: Record<string, unknown>,
    ) => Promise<{ value: string; messages: { message?: string }[] }>;
    images: { imgElement: (f: unknown) => unknown };
  };
  export default mammoth;
}

declare module "mammoth/mammoth.browser.js" {
  export * from "mammoth";
  import mammoth from "mammoth";
  export default mammoth;
}

declare module "pdfjs-dist/build/pdf.worker.min.mjs?url" {
  const url: string;
  export default url;
}
