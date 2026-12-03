// Contrato entre o frontend e a API, com fetch simulado (nenhuma chamada real).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

type Call = { url: string; init: RequestInit | undefined };
let calls: Call[];

function respond(status: number, body?: unknown, contentType = "application/json") {
  return vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (body === undefined) return new Response(null, { status });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return new Response(text, { status, headers: { "Content-Type": contentType } });
  });
}

beforeEach(() => {
  calls = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api: rotas e métodos", () => {
  it.each([
    ["config", () => api.config(), "GET", "/api/config"],
    ["runtime", () => api.runtime(), "GET", "/api/runtime"],
    ["runtimeStart", () => api.runtimeStart(), "POST", "/api/runtime/start"],
    ["runtimeStop", () => api.runtimeStop(), "POST", "/api/runtime/stop"],
    ["runtimeCompilation", () => api.runtimeCompilation(), "GET", "/api/runtime/compilation"],
    ["cards", () => api.cards(), "GET", "/api/cards"],
  ])("%s usa %s %s", async (_name, call, method, url) => {
    vi.stubGlobal("fetch", respond(200, {}));
    await call();
    expect(calls[0]?.url).toBe(url);
    expect(calls[0]?.init?.method).toBe(method);
  });

  it("swipe envia card_id no corpo JSON", async () => {
    vi.stubGlobal("fetch", respond(200, { card_id: "CARD-0001", granted: true, reason: null }));
    await api.swipe("CARD-0001");
    expect(calls[0]?.url).toBe("/api/rfid/swipe");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ card_id: "CARD-0001" });
  });

  it("emergency envia active booleano", async () => {
    vi.stubGlobal("fetch", respond(204));
    await api.emergency(true);
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ active: true });
  });

  it("204 retorna undefined sem tentar ler JSON", async () => {
    vi.stubGlobal("fetch", respond(204));
    await expect(api.passage()).resolves.toBeUndefined();
  });
});

describe("api: erros", () => {
  it("usa detail (string) da resposta de erro", async () => {
    vi.stubGlobal("fetch", respond(409, { detail: "operação disponível apenas no modo openplc" }));
    await expect(api.runtimeStart()).rejects.toThrow("modo openplc");
  });

  it("usa o statusText quando o corpo não é JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502, statusText: "Bad Gateway" })));
    await expect(api.config()).rejects.toThrow("Bad Gateway");
  });

  it("cai para HTTP <código> quando detail não é string (ex.: validação 422)", async () => {
    vi.stubGlobal("fetch", respond(422, { detail: [{ loc: ["body"], msg: "field required" }] }));
    await expect(api.swipe("x")).rejects.toThrow("HTTP 422");
  });

  it("propaga falha de rede (backend indisponível)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    await expect(api.runtime()).rejects.toThrow("Failed to fetch");
  });
});

describe("api: upload", () => {
  it("envia multipart com o campo file", async () => {
    vi.stubGlobal("fetch", respond(200, { UploadFileFail: "", CompilationStatus: "COMPILING" }));
    const file = new File([new Uint8Array([0x50, 0x4b])], "p.zip", { type: "application/zip" });
    const result = await api.runtimeUpload(file);
    expect(calls[0]?.url).toBe("/api/runtime/upload");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(calls[0]?.init?.body).toBeInstanceOf(FormData);
    expect((calls[0]?.init?.body as FormData).get("file")).toBeInstanceOf(File);
    expect(result.CompilationStatus).toBe("COMPILING");
  });

  it("mostra a mensagem de erro do backend (ex.: 413 limite de 10 MB)", async () => {
    vi.stubGlobal("fetch", respond(413, { detail: "arquivo maior que 10 MB" }));
    const file = new File(["x"], "big.zip");
    await expect(api.runtimeUpload(file)).rejects.toThrow("10 MB");
  });

  it("erro de upload sem JSON mostra o código HTTP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("oops", { status: 500 })));
    await expect(api.runtimeUpload(new File(["x"], "a.zip"))).rejects.toThrow("HTTP 500");
  });
});
