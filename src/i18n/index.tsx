import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect } from "preact/hooks";
import { EN_MESSAGES, type TranslationKey } from "./en";
import { ZH_CN_MESSAGES } from "./zhCN";

export type Language = "en" | "zh-CN";
export type { TranslationKey };

export const LANGUAGE_STORAGE_KEY = "rusty-g6-language";

export const LANGUAGE_OPTIONS: { id: Language; name: string }[] = [
  { id: "en", name: "English" },
  { id: "zh-CN", name: "简体中文" },
];

const CATALOGS: Record<Language, Record<TranslationKey, string>> = {
  en: EN_MESSAGES,
  "zh-CN": ZH_CN_MESSAGES,
};

export function normalizeLanguage(raw?: string | null): Language {
  return raw === "zh-CN" ? "zh-CN" : "en";
}

export function translate(
  language: Language,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const template = CATALOGS[language][key] ?? EN_MESSAGES[key];
  if (!vars) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
  );
}

interface I18nContextValue {
  language: Language;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  language: "en",
  t: (key, vars) => translate("en", key, vars),
});

export function I18nProvider({
  language,
  children,
}: {
  language: Language;
  children: ComponentChildren;
}) {
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value: I18nContextValue = {
    language,
    t: (key, vars) => translate(language, key, vars),
  };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
