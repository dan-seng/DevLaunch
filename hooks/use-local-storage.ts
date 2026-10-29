"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

interface CachedSnapshot {
  raw: string | null;
  value: unknown;
}

const snapshots = new Map<string, CachedSnapshot>();
const listeners = new Map<string, Set<() => void>>();

function readRaw(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function readSnapshot<T>(key: string, initialValue: T): T {
  const raw = readRaw(key);
  const cached = snapshots.get(key);
  if (cached?.raw === raw) return cached.value as T;

  let value = initialValue;
  if (raw !== null) {
    try { value = JSON.parse(raw) as T; } catch { /* use the initial value for invalid stored data */ }
  }
  snapshots.set(key, { raw, value });
  return value;
}

function subscribeToKey(key: string, listener: () => void) {
  let keyListeners = listeners.get(key);
  if (!keyListeners) {
    keyListeners = new Set();
    listeners.set(key, keyListeners);
  }
  keyListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== key) return;
    snapshots.delete(key);
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    keyListeners?.delete(listener);
    if (!keyListeners?.size) listeners.delete(key);
    window.removeEventListener("storage", onStorage);
  };
}

function notifyKey(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

const subscribeToHydration = () => () => {};
const getHydratedSnapshot = () => true;
const getServerHydratedSnapshot = () => false;

export function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | ((prev: T) => T)) => void, boolean] {
  const initialValueRef = useRef(initialValue);
  const subscribe = useCallback((listener: () => void) => subscribeToKey(key, listener), [key]);
  const getSnapshot = useCallback(() => readSnapshot(key, initialValueRef.current), [key]);
  const getServerSnapshot = useCallback(() => initialValueRef.current, []);
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(subscribeToHydration, getHydratedSnapshot, getServerHydratedSnapshot);

  const setStored = useCallback((update: T | ((prev: T) => T)) => {
    const current = readSnapshot<T>(key, initialValueRef.current);
    const value = typeof update === "function" ? (update as (previous: T) => T)(current) : update;
    const serialized = JSON.stringify(value) ?? "null";
    try { window.localStorage.setItem(key, serialized); } catch { /* storage can be unavailable or full */ }
    snapshots.set(key, { raw: readRaw(key), value });
    notifyKey(key);
  }, [key]);

  return [stored, setStored, hydrated];
}
