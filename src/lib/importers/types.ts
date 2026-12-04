/** Document importers: PDF / DOCX → editable Markdown. */

export interface ImportResult {
  markdown: string;
  /** Suggested document title (from filename or detected heading). */
  title: string;
  /** Non-fatal notes shown to the user after import. */
  warnings: string[];
}

export interface DocumentImporter {
  /** file extension without dot, lowercase */
  id: string;
  /** i18n key for the label */
  labelKey: string;
  /** e.g. ["pdf"] or ["docx", "doc"] */
  extensions: string[];
  /** mime types accepted by the file picker */
  mimes: string[];
  /** Convert file bytes to Markdown. */
  convert(bytes: ArrayBuffer, filename: string): Promise<ImportResult>;
}

const importers: DocumentImporter[] = [];
const byExt = new Map<string, DocumentImporter>();

export function registerImporter(imp: DocumentImporter): void {
  importers.push(imp);
  for (const ext of imp.extensions) {
    byExt.set(ext.toLowerCase(), imp);
  }
}

export function getImporterForExt(ext: string): DocumentImporter | null {
  return byExt.get(ext.replace(/^\./, "").toLowerCase()) ?? null;
}

export function allImporters(): DocumentImporter[] {
  return [...importers];
}

/** All extensions the import dialog accepts. */
export function acceptedExtensions(): string[] {
  return [...byExt.keys()];
}

export function titleFromFilename(filename: string): string {
  return filename.replace(/\.(pdf|docx?|rtf|odt)$/i, "").trim() || "未命名导入";
}
