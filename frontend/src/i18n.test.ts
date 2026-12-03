// Consistência dos dicionários ja / en / pt e da persistência do idioma.
import { afterEach, describe, expect, it, vi } from "vitest";
import { dictionaries, getLang, LANGS, locale, setLang, t, type Lang } from "./i18n";

const CJK = /[぀-ヿ一-鿿]/;

describe("dicionários", () => {
  it("ja, en e pt têm exatamente as mesmas chaves", () => {
    const keys = (l: Lang) => Object.keys(dictionaries[l]).sort();
    expect(keys("en")).toEqual(keys("ja"));
    expect(keys("pt")).toEqual(keys("ja"));
  });

  it("nenhum texto vazio", () => {
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(dictionaries[lang])) {
        expect(value.trim(), `${lang}.${key}`).not.toBe("");
      }
    }
  });

  it("japonês usa caracteres japoneses em todos os textos", () => {
    const missing = Object.entries(dictionaries.ja).filter(([, v]) => !CJK.test(v)).map(([k]) => k);
    expect(missing).toEqual([]);
  });

  it("inglês e português não contêm caracteres japoneses", () => {
    for (const lang of ["en", "pt"] as const) {
      const leaked = Object.entries(dictionaries[lang]).filter(([, v]) => CJK.test(v)).map(([k]) => k);
      expect(leaked, lang).toEqual([]);
    }
  });

  it("texto de segurança aparece nos três idiomas", () => {
    for (const lang of LANGS) {
      expect(dictionaries[lang].safetyNote.length).toBeGreaterThan(10);
    }
  });

  it("nenhum texto de tradução contém segredos de exemplo ou senhas", () => {
    for (const lang of LANGS) {
      for (const value of Object.values(dictionaries[lang])) {
        expect(value).not.toMatch(/password=|token=|Bearer |secret/i);
      }
    }
  });
});

describe("idioma", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang("ja");
  });

  it("padrão é japonês", () => {
    expect(getLang()).toBe("ja");
    expect(t("events")).toBe(dictionaries.ja.events);
  });

  it("setLang troca o dicionário e o locale de data", () => {
    setLang("en");
    expect(t("events")).toBe(dictionaries.en.events);
    expect(locale()).toBe("en-US");
    setLang("pt");
    expect(locale()).toBe("pt-BR");
  });

  it("persiste a escolha no localStorage quando disponível", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    setLang("en");
    expect(store.get("aiplc.lang")).toBe("en");
  });

  it("funciona sem localStorage (ambiente sem armazenamento)", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(() => setLang("pt")).not.toThrow();
    expect(t("events")).toBe(dictionaries.pt.events);
  });
});
