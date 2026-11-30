"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ToolImage } from "./useToolImage";

export const LOCAL_TOOL_IMAGES = ["/tool-wear/image-1.png", "/tool-wear/image-2.png"] as const;
const STORAGE_KEY = "pqm.toolImage.mode";
type Mode = "live" | "local";
let state: { mode: Mode; enteredAt: number; trigger: ToolImage | null } = { mode: "live", enteredAt: 0, trigger: null };
const serverState = state;
let initialized = false;
let latest: ToolImage | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function setToolImageMode(mode: Mode) {
  state = { mode, enteredAt: Date.now(), trigger: null };
  try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* storage is optional */ }
  notify();
}

export function resetToolImageMode() {
  state = { ...state, enteredAt: Date.now(), trigger: null };
  notify();
}

/** Called for validated captures, including reconnect snapshots; old captures cannot advance local mode. */
export function observeToolImage(image: ToolImage) {
  if (latest && latest.receivedSequence > image.receivedSequence) return;
  const previous = latest;
  latest = image;
  if (state.mode !== "local" || state.trigger || previous?.captureId === image.captureId) return;
  if (Date.parse(image.receivedAt) <= state.enteredAt || !Number.isFinite(Date.parse(image.receivedAt))) return;
  state = { ...state, trigger: image };
  notify();
}

export function useToolImageMode() {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => serverState);
  useEffect(() => {
    if (initialized) return;
    initialized = true;
    try { if (localStorage.getItem(STORAGE_KEY) === "local") setToolImageMode("local"); } catch { /* default live */ }
  }, []);
  return snapshot;
}
