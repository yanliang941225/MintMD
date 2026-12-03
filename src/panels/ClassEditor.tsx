import { useState } from "react";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";

export interface ClassSpec {
  name: string;
  attributes: string[];
  methods: string[];
}

/** Small dialog to author a UML class: name, attributes (one per line), methods. */
export function ClassEditor({
  initial,
  onConfirm,
  onClose,
}: {
  initial?: ClassSpec;
  onConfirm: (spec: ClassSpec) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? "OrderService");
  const [attrs, setAttrs] = useState(
    initial?.attributes?.length
      ? initial.attributes.join("\n")
      : "+ id: int\n+ name: string",
  );
  const [methods, setMethods] = useState(
    initial?.methods?.length
      ? initial.methods.join("\n")
      : "+ create(): void\n+ delete(): void",
  );

  const submit = () => {
    onConfirm({
      name: name.trim() || "ClassName",
      attributes: attrs.split("\n").map((s) => s.trim()).filter(Boolean),
      methods: methods.split("\n").map((s) => s.trim()).filter(Boolean),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal class-editor"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            <Icon name="edit" size={16} /> {initial ? t("classEditor.editTitle") : t("classEditor.title")}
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
          <label className="field">
            <span>{t("classEditor.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label className="field">
            <span>{t("classEditor.attrs")}</span>
            <textarea
              rows={5}
              value={attrs}
              onChange={(e) => setAttrs(e.target.value)}
              placeholder="+ id: int&#10;+ name: string"
            />
            <small className="field-hint">{t("classEditor.lineHint")}</small>
          </label>
          <label className="field">
            <span>{t("classEditor.methods")}</span>
            <textarea
              rows={5}
              value={methods}
              onChange={(e) => setMethods(e.target.value)}
              placeholder="+ get(): void"
            />
          </label>
        </div>
        <div className="ie-footer">
          <span className="about-text">{t("classEditor.hint")}</span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="primary-btn" onClick={submit}>
              {t("classEditor.insert")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
