import { useState, type ReactNode } from 'react';
import { getUiSession, setUiSession, store, useStoreData } from '../appStore';
import { DOCTORS } from '../../data/doctors';
import { DoctorCard } from '../components/DoctorAvatar';
import { seedDemo, seedDoctorDemos } from '../../data/demo';

/** Demo doctor login: two demo accounts, one tap each. No real patient data. */
export function DoctorGate({ children }: { children: ReactNode }) {
  useStoreData();
  // read the session on every render: after "Çıkış" the gate may stay mounted, and a stale
  // id in component state rendered the dashboard without a doctor (crash, blank page)
  const [, rerender] = useState(0);
  const doctorId = getUiSession().doctorId;
  if (doctorId && DOCTORS.some((d) => d.id === doctorId)) return <>{children}</>;
  const login = (id: string) => {
    if (!store.findByAccessCode('DEMO01')) seedDemo(store);
    else seedDoctorDemos(store);
    setUiSession({ ...getUiSession(), doctor: true, doctorId: id });
    rerender((n) => n + 1);
  };
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="card">
        <h1>Doktor girişi</h1>
        <p className="muted">Demo hesaplardan biriyle giriş yapın. Her doktor yalnızca kendi hastalarını, programlarını ve bildirimlerini görür. Tüm hastalar kurgusal demo verisidir.</p>
      </div>
      {DOCTORS.map((d) => (
        <DoctorCard key={d.id} d={d} onClick={() => login(d.id)} testId={`login-${d.id}`} cta="Giriş →" />
      ))}
    </div>
  );
}

export function logoutDoctor() {
  setUiSession({ ...getUiSession(), doctor: false, doctorId: undefined });
}
