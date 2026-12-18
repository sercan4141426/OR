import { useState, type ReactNode } from 'react';
import { rememberPatient, rememberedPatient, store } from '../appStore';
import { go } from '../router';

/**
 * A patient page opens only for the patient signed in on this device (access code / registration).
 * Opening `#/patient/<id>` of someone else asks for that patient's access code.
 * Prototype limit: data still lives in this browser's storage; real isolation needs a backend.
 */
export function PatientGuard({ patientId, children }: { patientId: string; children: ReactNode }) {
  const [ok, setOk] = useState(rememberedPatient() === patientId);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  if (ok) return <>{children}</>;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = store.findByAccessCode(code);
    if (p && p.id === patientId) {
      rememberPatient(p.id);
      setOk(true);
    } else setErr('Erişim kodu bu hasta profiline ait değil.');
  };
  return (
    <form className="card stack" style={{ maxWidth: 460, margin: '0 auto' }} onSubmit={submit} data-testid="patient-guard">
      <h1>Hasta girişi</h1>
      <p className="muted">Bu profili açmak için hastanın erişim kodunu girin.</p>
      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Erişim kodu" aria-label="Erişim kodu" data-testid="guard-code" autoCapitalize="characters" />
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="ghost" onClick={() => go('patient')}>Geri</button>
        <button className="primary" type="submit" data-testid="guard-submit">Aç</button>
      </div>
    </form>
  );
}
