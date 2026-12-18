import type { Doctor } from './models';

/** Demo doctor accounts. Dr. Demo is entirely fictional. No real patient data is used. */
export const DOCTORS: Doctor[] = [
  { id: 'dr-sercan', name: 'Dr. Sercan Oktar', specialty: 'Ortopedi ve Travmatoloji', focus: 'Total diz protezi ve diz cerrahisi', initials: 'SO', color: '#0f5fb8', demo: true },
  { id: 'dr-demo', name: 'Dr. Demo', specialty: 'Ortopedi ve Travmatoloji', focus: 'Omuz ve kalça cerrahisi', initials: 'DD', color: '#0a8f7a', demo: true },
];

/**
 * Doctors registered on this device (prototype: kept locally, protected by a PIN hash).
 * This is NOT identity verification: a real product needs a backend with verified
 * professional identity (e.g. diploma / registry check) and proper authentication.
 */
export interface RegisteredDoctor extends Doctor {
  pinHash: string;
  createdAt: string;
}
const KEY = 'orthorehab.doctors';
const COLORS = ['#6d28d9', '#b45309', '#be185d', '#0e7490', '#4d7c0f'];

function loadRegistered(): RegisteredDoctor[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as RegisteredDoctor[];
  } catch {
    return [];
  }
}

export function allDoctors(): Doctor[] {
  return [...DOCTORS, ...loadRegistered()];
}

export function getDoctor(id: string | undefined): Doctor | undefined {
  return allDoctors().find((d) => d.id === id);
}

export function isRegistered(id: string): boolean {
  return loadRegistered().some((d) => d.id === id);
}

export function registerDoctor(d: { name: string; specialty: string; focus: string; pinHash: string }): RegisteredDoctor {
  const list = loadRegistered();
  const name = d.name.trim();
  if (name.length < 3) throw new Error('Ad soyad en az 3 karakter olmalı.');
  if (allDoctors().some((x) => x.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) throw new Error('Bu isimde bir doktor zaten kayıtlı.');
  const initials = name.replace(/^dr\.?\s*/i, '').split(/\s+/).map((w) => w[0]?.toLocaleUpperCase('tr') ?? '').join('').slice(0, 2) || 'DR';
  const doc: RegisteredDoctor = {
    id: 'dr-' + Math.random().toString(36).slice(2, 9),
    name: /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`,
    specialty: d.specialty.trim() || 'Ortopedi ve Travmatoloji',
    focus: d.focus.trim(),
    initials,
    color: COLORS[list.length % COLORS.length],
    demo: false,
    pinHash: d.pinHash,
    createdAt: new Date().toISOString(),
  };
  localStorage.setItem(KEY, JSON.stringify([...list, doc]));
  return doc;
}

export function checkDoctorPin(id: string, pinHash: string): boolean {
  return loadRegistered().some((d) => d.id === id && d.pinHash === pinHash);
}
