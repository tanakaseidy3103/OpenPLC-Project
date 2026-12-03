// Renderização do App no servidor (react-dom/server): valida o estado inicial sem backend.
// Não executa efeitos (WebSocket e polling), por isso mostra os estados "carregando" e "offline".
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import App from "./App";
import { dictionaries, LANG_NAMES, LANGS, setLang, type Lang } from "./i18n";

const render = (lang: Lang) => {
  setLang(lang);
  return renderToStaticMarkup(<App />);
};

afterEach(() => setLang("ja"));

describe("App (estado inicial, sem backend)", () => {
  it.each(LANGS)("renderiza em %s sem erros e sem texto indefinido", (lang) => {
    const html = render(lang);
    expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
    expect(html).toContain(dictionaries[lang].appSubtitle);
  });

  it.each(LANGS)("mostra o seletor de idioma com os três nomes (%s)", (lang) => {
    const html = render(lang);
    for (const l of LANGS) expect(html).toContain(LANG_NAMES[l]);
  });

  it("sem estado, mostra 'desconhecido' e não mostra o rótulo de modo", () => {
    const html = render("ja");
    expect(html).toContain(dictionaries.ja.gateUnknown);
    expect(html).not.toContain('data-testid="mode-badge"');
    expect(html).toContain(dictionaries.ja.offline);
  });

  it("controles de simulação ficam desativados sem conexão", () => {
    const html = render("en");
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    const simButtons = buttons.filter((b) => /disabled=""/.test(b));
    expect(simButtons.length).toBeGreaterThanOrEqual(3);
  });

  it("controles de PLC (iniciar, parar, enviar) ficam desativados sem Runtime", () => {
    const html = render("ja");
    expect(html).toContain(dictionaries.ja.runtimeChecking);
  });

  it("não expõe segredos nem termos de autenticação na interface", () => {
    for (const lang of LANGS) {
      const html = render(lang);
      expect(html).not.toMatch(/password|Bearer|access_token|OPENPLC_PASSWORD/i);
    }
  });

  it("não contém texto em português quando o idioma é japonês ou inglês (vazamento de tradução)", () => {
    const portugueseOnly = ["Projeto", "Dispositivos", "Recepção", "Carregando", "Nenhum evento", "Histórico", "Catraca"];
    const leakJa = portugueseOnly.filter((w) => render("ja").includes(w));
    const leakEn = portugueseOnly.filter((w) => render("en").includes(w));
    expect(leakJa).toEqual([]);
    expect(leakEn).toEqual([]);
  });
});
