import type { AccessResult, AppConfig, Card, CompilationStatus, RuntimeStatus } from "./types";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.json().then((j: { detail?: unknown }) => j.detail, () => res.statusText);
    throw new Error(typeof detail === "string" ? detail : `HTTP ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  // simulação
  swipe: (card_id: string) => request<AccessResult>("POST", "/api/rfid/swipe", { card_id }),
  passage: () => request<void>("POST", "/api/sensors/passage"),
  emergency: (active: boolean) => request<void>("POST", "/api/emergency", { active }),
  cards: () => request<Card[]>("GET", "/api/cards"),
  // sistema e OpenPLC Runtime
  config: () => request<AppConfig>("GET", "/api/config"),
  runtime: () => request<RuntimeStatus>("GET", "/api/runtime"),
  runtimeStart: () => request<{ result: string; plc_status: string | null }>("POST", "/api/runtime/start"),
  runtimeStop: () => request<{ result: string; plc_status: string | null }>("POST", "/api/runtime/stop"),
  runtimeCompilation: () => request<CompilationStatus>("GET", "/api/runtime/compilation"),
  runtimeUpload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetch("/api/runtime/upload", { method: "POST", body: form }).then(async (res) => {
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.detail === "string" ? json.detail : `HTTP ${res.status}`);
      return json as { CompilationStatus: string };
    });
  },
};
