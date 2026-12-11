import { io } from "socket.io-client";
import { baseURL } from "../api";

const socketPool = new Map();

export const resolveSocketUrl = (preferredUrl) => {
  if (
    preferredUrl &&
    !(import.meta.env.MODE === "production" && String(preferredUrl).includes("localhost"))
  ) {
    return preferredUrl;
  }
  return baseURL || "http://localhost:5000";
};

/**
 * Acquires a reference-counted shared Socket.IO client per URL so multiple
 * providers/pages in the same browser tab share one persistent WebSocket.
 */
export const acquireSharedSocket = (
  preferredUrl,
  options = { transports: ["websocket", "polling"] }
) => {
  const url = resolveSocketUrl(preferredUrl);
  let entry = socketPool.get(url);

  if (!entry || entry.socket.disconnected) {
    if (entry && entry.socket.disconnected && !entry.socket.active) {
      socketPool.delete(url);
      entry = null;
    }
  }

  if (!entry) {
    const socket = io(url, options);
    entry = { socket, count: 0 };
    socketPool.set(url, entry);
  }

  entry.count += 1;
  let released = false;

  const release = () => {
    if (released) return;
    released = true;
    const current = socketPool.get(url);
    if (!current || current !== entry) return;
    current.count = Math.max(0, current.count - 1);
    if (current.count === 0) {
      socketPool.delete(url);
      current.socket.disconnect();
    }
  };

  return { socket: entry.socket, release };
};
