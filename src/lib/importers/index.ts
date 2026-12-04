import { registerImporter, type ImportResult } from "./types";
import { pdfImporter } from "./pdf";
import { docxImporter } from "./docx";

let installed = false;

export function installBuiltinImporters(): void {
  if (installed) return;
  installed = true;
  registerImporter(pdfImporter);
  registerImporter(docxImporter);
}

export {
  registerImporter,
  getImporterForExt,
  allImporters,
  acceptedExtensions,
  titleFromFilename,
} from "./types";
export type { DocumentImporter, ImportResult } from "./types";

/** Convert a picked file's bytes into Markdown using the right importer. */
export async function importDocumentFile(file: File): Promise<ImportResult> {
  installBuiltinImporters();
  const { getImporterForExt, titleFromFilename } = await import("./types");
  const ext = file.name.split(".").pop() ?? "";
  const importer = getImporterForExt(ext);
  if (!importer) {
    throw new Error(`暂不支持 .${ext} 格式`);
  }
  const bytes = await file.arrayBuffer();
  const result = await importer.convert(bytes, file.name);
  return {
    ...result,
    title: result.title || titleFromFilename(file.name),
  };
}
