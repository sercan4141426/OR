import type { Doctor } from './models';

/** Demo doctor accounts. Dr. Demo is entirely fictional. No real patient data is used. */
export const DOCTORS: Doctor[] = [
  { id: 'dr-sercan', name: 'Dr. Sercan Oktar', specialty: 'Ortopedi ve Travmatoloji', focus: 'Total diz protezi ve diz cerrahisi', initials: 'SO', color: '#0f5fb8', demo: true },
  { id: 'dr-demo', name: 'Dr. Demo', specialty: 'Ortopedi ve Travmatoloji', focus: 'Omuz ve kalça cerrahisi', initials: 'DD', color: '#0a8f7a', demo: true },
];

export function getDoctor(id: string | undefined): Doctor | undefined {
  return DOCTORS.find((d) => d.id === id);
}
