/** Keep a /ws/ui socket open so app-mode agent can exit when the browser leaves. */

export type WebSocketCtor = new (url: string) => WebSocket;

export function uiPresenceUrl(host: string = location.host, protocol: string = location.protocol): string {
  const proto = protocol === "https:" ? "wss" : "ws";
  return `${proto}://${host}/ws/ui`;
}

export function startAppPresence(WebSocketImpl: WebSocketCtor = WebSocket): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;

  function connect() {
    if (closed) return;
    ws = new WebSocketImpl(uiPresenceUrl());
    ws.onclose = () => {
      ws = null;
      if (closed) return;
      retry = setTimeout(connect, 500);
    };
  }

  connect();

  return () => {
    closed = true;
    if (retry) clearTimeout(retry);
    ws?.close();
    ws = null;
  };
}
