import { useState, type ReactNode } from 'react';
import { getUiSession, setUiSession, store, useStoreData } from '../appStore';
import { sha256 } from '../../platform';

/** Local PIN lock for the clinician panel (device-level protection in this serverless prototype). */
export function DoctorGate({ children }: { children: ReactNode }) {
  useStoreData();
  const [ok, setOk] = useState(!!getUiSession().doctor);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [err, setErr] = useState('');
  const hash = store.settings().doctorPinHash;

  if (ok) return <>{children}</>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!/^\d{4,8}$/.test(pin)) return setErr('PIN 4-8 haneli rakamlardan oluşmalı.');
    if (!hash) {
      if (pin !== pin2) return setErr('PIN kodları eşleşmiyor.');
      store.updateSettings({ doctorPinHash: await sha256('orthorehab:' + pin) });
    } else if ((await sha256('orthorehab:' + pin)) !== hash) {
      return setErr('PIN hatalı.');
    }
    setUiSession({ ...getUiSession(), doctor: true });
    setOk(true);
  };

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 420, margin: '0 auto' }}>
      <h1>Doktor paneli</h1>
      <p className="muted">{hash ? 'Panel PIN kodunuzu girin.' : 'Bu cihazda paneli korumak için bir PIN belirleyin.'}</p>
      <div className="field">
        <label htmlFor="pin">PIN</label>
        <input id="pin" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
      </div>
      {!hash && (
        <div className="field">
          <label htmlFor="pin2">PIN (tekrar)</label>
          <input id="pin2" type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={(e) => setPin2(e.target.value)} />
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <button className="primary big" type="submit" data-testid="pin-submit">{hash ? 'Giriş' : 'PIN belirle ve gir'}</button>
    </form>
  );
}
