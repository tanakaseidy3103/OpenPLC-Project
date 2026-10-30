import type { AccessResult, Card } from "./types";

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
  swipe: (card_id: string) => request<AccessResult>("POST", "/api/rfid/swipe", { card_id }),
  passage: () => request<void>("POST", "/api/sensors/passage"),
  emergency: (active: boolean) => request<void>("POST", "/api/emergency", { active }),
  cards: () => request<Card[]>("GET", "/api/cards"),
};
