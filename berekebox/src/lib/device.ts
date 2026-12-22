"use client";
import { useSyncExternalStore } from "react";

/** Things that live on the buyer's or venue's own device. */
const listeners = new Set<() => void>();
function read(key: string): string | null {
  try {
    return localStorage.getItem(`bb:${key}`);
  } catch {
    return null;
  }
}
export function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(`bb:${key}`);
    else localStorage.setItem(`bb:${key}`, value);
  } catch {
    /* private mode: the value just does not persist */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
};
/** undefined while rendering on the server, null when unset. */
export const useDevice = (key: string) => useSyncExternalStore(subscribe, () => read(key), () => undefined);

export function useFavourites() {
  const raw = useDevice("favs");
  const ids: string[] = raw ? JSON.parse(raw) : [];
  return { ids, toggle: (id: string) => write("favs", JSON.stringify(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])) };
}

export const device = {
  get: read,
  orderTokens: (): string[] => JSON.parse(read("orders") ?? "[]"),
  addOrder: (token: string) => write("orders", JSON.stringify([token, ...device.orderTokens()].slice(0, 100))),
};

/** Venue and admin links carry the secret after `#`, so it never reaches server logs. */
export function takeTokenFromHash(kind: "partner" | "admin") {
  const token = window.location.hash.slice(1);
  if (token.length < 20) return;
  write(kind, token);
  history.replaceState(null, "", window.location.pathname);
}
