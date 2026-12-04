import { useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";
import { importDocumentFile } from "../lib/importers";
import type { ImportResult } from "../lib/importers";

export interface ImportDialogProps {
  onClose: () => void;
  /** Open the converted Markdown as a new document. */
  onImported: (result: ImportResult) => void;
}

/** Pick a PDF / Word file, convert to editable Markdown, open in a new tab. */
export function ImportDialog({ onClose, onImported }: ImportDialogProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await importDocumentFile(file);
      setResult(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal import-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            <Icon name="fileOpen" size={16} /> {t("import.title")}
          </h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="modal-body">
          <p className="about-text">{t("import.hint")}</p>

          <button
            type="button"
            className="import-drop"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            <Icon name="export" size={22} />
            <span>{busy ? t("import.converting") : t("import.pick")}</span>
            <small>{t("import.formats")}</small>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            onChange={(e) => void handleFiles(e.target.files)}
          />

          {error && (
            <div className="diagram-error" style={{ display: "block" }}>
              {error}
            </div>
          )}

          {result && (
            <div className="import-result">
              <div className="import-result-head">
                <b>{result.title}</b>
                <span>
                  {result.markdown.length.toLocaleString()} {t("import.chars")}
                </span>
              </div>
              {result.warnings.length > 0 && (
                <ul className="import-warnings">
                  {result.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              <pre className="clip-md-preview import-preview">
                {result.markdown.slice(0, 2500)}
              </pre>
            </div>
          )}
        </div>

        <div className="ie-footer">
          <span className="about-text">
            {t("import.footNote")}
          </span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!result}
              onClick={() => {
                if (result) {
                  onImported(result);
                  onClose();
                }
              }}
            >
              {t("import.openDoc")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
