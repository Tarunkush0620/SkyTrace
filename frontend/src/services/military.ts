import type {
  MilitaryProviderHealth,
  MilitaryResponse,
} from "../types/military";
import { API_URL } from "./aircraft";

export async function getMilitaryAircraft(): Promise<MilitaryResponse> {
  const res = await fetch(`${API_URL}/api/military`);
  if (!res.ok) throw new Error("Military feed unavailable");
  return res.json();
}

export async function getMilitaryProviders(): Promise<MilitaryProviderHealth> {
  const res = await fetch(`${API_URL}/api/military/providers`);
  if (!res.ok) throw new Error("Military provider health unavailable");
  return res.json();
}

export function connectMilitaryFeed(
  onUpdate: (data: MilitaryResponse) => void,
  onStatus?: (connected: boolean) => void
): { close: () => void } {
  let socket: WebSocket | null = null;
  let closed = false;
  let retryTimer: number | null = null;

  const connect = () => {
    if (closed) return;
    socket = new WebSocket(API_URL.replace(/^http/, "ws") + "/ws/military");

    socket.onopen = () => onStatus?.(true);
    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "military_update") {
          onUpdate(msg);
        }
      } catch {
        // Ignore malformed frame
      }
    };
    socket.onclose = () => {
      onStatus?.(false);
      if (!closed) {
        retryTimer = window.setTimeout(connect, 4000);
      }
    };
    socket.onerror = () => onStatus?.(false);
  };

  connect();

  return {
    close: () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    },
  };
}
