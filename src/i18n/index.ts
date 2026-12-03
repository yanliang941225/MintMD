import React, { createContext, useCallback, useContext, useMemo } from "react";
import { zhCN, type MessageKey } from "./locales/zh-CN";
import { enUS } from "./locales/en-US";

export type LocaleId = "zh-CN" | "en-US";

export const LOCALES: { id: LocaleId; label: string }[] = [
  { id: "zh-CN", label: "简体中文" },
  { id: "en-US", label: "English" },
];

const DICTS: Record<LocaleId, Record<MessageKey, string>> = {
  "zh-CN": zhCN,
  "en-US": enUS,
};

/** Detect a supported locale from the system; default Chinese. */
export function detectLocale(): LocaleId {
  try {
    const langs = navigator.languages?.length
      ? navigator.languages
      : [navigator.language];
    for (const lang of langs) {
      const lower = (lang || "").toLowerCase();
      if (lower.startsWith("zh")) return "zh-CN";
      if (lower.startsWith("en")) return "en-US";
    }
  } catch {
    /* non-browser env */
  }
  return "zh-CN";
}

export type TranslateVars = Record<string, string | number>;

/** Interpolate `{name}` placeholders. */
function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export function translate(
  locale: LocaleId,
  key: MessageKey,
  vars?: TranslateVars,
): string {
  const dict = DICTS[locale] ?? DICTS["zh-CN"];
  const template = dict[key] ?? DICTS["zh-CN"][key] ?? key;
  return interpolate(template, vars);
}

/* ---------- React binding ---------- */

export interface I18nContextValue {
  locale: LocaleId;
  setLocale: (locale: LocaleId) => void;
  t: (key: MessageKey, vars?: TranslateVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  children,
  locale,
  onLocaleChange,
}: {
  children: React.ReactNode;
  locale: LocaleId;
  onLocaleChange: (locale: LocaleId) => void;
}) {
  const t = useCallback(
    (key: MessageKey, vars?: TranslateVars) => translate(locale, key, vars),
    [locale],
  );
  const value = useMemo(
    () => ({ locale, setLocale: onLocaleChange, t }),
    [locale, onLocaleChange, t],
  );
  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Fallback for components rendered outside the provider (tests)
    return {
      locale: "zh-CN",
      setLocale: () => undefined,
      t: (key, vars) => translate("zh-CN", key, vars),
    };
  }
  return ctx;
}

/** Imperative translate (for stores / non-React code). */
let currentLocale: LocaleId = detectLocale();
const listeners = new Set<() => void>();

export function getLocale(): LocaleId {
  return currentLocale;
}

export function setGlobalLocale(locale: LocaleId): void {
  currentLocale = locale;
  listeners.forEach((fn) => fn());
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function t(key: MessageKey, vars?: TranslateVars): string {
  return translate(currentLocale, key, vars);
}

export type { MessageKey };
