import { useSyncExternalStore } from 'react';
import { DataStore, MemoryBackend } from '../data/store';

function backend() {
  try {
    const k = '__orthorehab_probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return new MemoryBackend();
  }
}

export const store = new DataStore(backend());

/** Re-renders the component whenever the data store changes. */
export function useStoreData() {
  return useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.snapshot(),
  );
}

const SESSION_KEY = 'orthorehab.session';
export interface UiSession {
  patientId?: string;
  doctor?: boolean;
}
export function getUiSession(): UiSession {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? '{}');
  } catch {
    return {};
  }
}
export function setUiSession(s: UiSession) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
}
export function rememberPatient(id: string | null) {
  if (id) localStorage.setItem('orthorehab.patient', id);
  else localStorage.removeItem('orthorehab.patient');
}
export function rememberedPatient(): string | null {
  return localStorage.getItem('orthorehab.patient');
}
