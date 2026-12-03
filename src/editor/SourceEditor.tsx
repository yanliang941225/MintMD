import { useRef } from "react";

export interface SourceEditorProps {
  value: string;
  onChange: (v: string) => void;
  fontSize: number;
  fontFamily: string;
}

/** Plain-text markdown source editor used in 源码模式. */
export function SourceEditor({
  value,
  onChange,
  fontSize,
  fontFamily,
}: SourceEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  return (
    <textarea
      ref={ref}
      className="source-editor"
      value={value}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      style={{ fontSize, fontFamily }}
      placeholder="# 从 Markdown 源码开始…"
    />
  );
}
