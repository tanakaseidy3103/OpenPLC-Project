import { useEffect, useState } from "react";
import { applyMessage, initialLive, parseMessage, type LiveState } from "./live";

export function useLive(): LiveState & { online: boolean } {
  const [live, setLive] = useState<LiveState>(initialLive);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: number | undefined;
    let delay = 500;
    let stopped = false;

    const connect = () => {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      ws.onopen = () => {
        setOnline(true);
        delay = 500;
      };
      ws.onmessage = (ev) => {
        const msg = parseMessage(String(ev.data));
        if (msg) setLive((prev) => applyMessage(prev, msg));
      };
      ws.onclose = () => {
        setOnline(false);
        // Sem conexão o estado é desconhecido: descarta o último estado em vez de exibi-lo como atual.
        setLive((prev) => ({ ...prev, state: null }));
        if (!stopped) retry = window.setTimeout(connect, (delay = Math.min(delay * 2, 8000)));
      };
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      ws?.close();
    };
  }, []);

  return { ...live, online };
}
