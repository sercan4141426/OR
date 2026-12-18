import { useState, type ReactNode } from 'react';
import { getUiSession, setUiSession, store, useStoreData } from '../appStore';
import { DOCTORS, allDoctors, checkDoctorPin, isRegistered, registerDoctor } from '../../data/doctors';
import { DoctorCard } from '../components/DoctorAvatar';
import { seedDemo, seedDoctorDemos } from '../../data/demo';
import { sha256 } from '../../platform';

/**
 * Doctor login. Two demo accounts (one tap, fictional data) and doctors registered on this
 * device (PIN). Prototype only: not identity verification; a product needs a backend.
 */
export function DoctorGate({ children }: { children: ReactNode }) {
  useStoreData();
  // read the session on every render: after "Çıkış" the gate may stay mounted, and a stale
  // id in component state rendered the dashboard without a doctor (crash, blank page)
  const [, rerender] = useState(0);
  const [mode, setMode] = useState<'list' | 'register' | { pinFor: string }>('list');
  const [form, setForm] = useState({ name: '', specialty: 'Ortopedi ve Travmatoloji', focus: '', pin: '', pin2: '' });
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const doctorId = getUiSession().doctorId;
  if (doctorId && allDoctors().some((d) => d.id === doctorId)) return <>{children}</>;

  const enter = (id: string) => {
    if (DOCTORS.some((d) => d.id === id)) {
      if (!store.findByAccessCode('DEMO01')) seedDemo(store);
      else seedDoctorDemos(store);
    }
    setUiSession({ ...getUiSession(), doctor: true, doctorId: id });
    setMode('list'); // the gate stays mounted: after a later logout it must show the list again
    setPin('');
    setForm({ name: '', specialty: 'Ortopedi ve Travmatoloji', focus: '', pin: '', pin2: '' });
    rerender((n) => n + 1);
  };
  const choose = (id: string) => {
    setErr('');
    if (isRegistered(id)) {
      setPin('');
      setMode({ pinFor: id });
    } else enter(id);
  };
  const submitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof mode !== 'object') return;
    if (checkDoctorPin(mode.pinFor, await sha256(pin))) enter(mode.pinFor);
    else setErr('PIN hatalı.');
  };
  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!/^\d{4,8}$/.test(form.pin)) return setErr('PIN 4–8 haneli bir sayı olmalı.');
    if (form.pin !== form.pin2) return setErr('PIN’ler aynı değil.');
    try {
      const d = registerDoctor({ name: form.name, specialty: form.specialty, focus: form.focus, pinHash: await sha256(form.pin) });
      enter(d.id);
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  if (mode === 'register') {
    return (
      <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
        <form className="card stack" onSubmit={submitRegister} data-testid="doctor-register-form">
          <h1>Doktor kaydı</h1>
          <p className="notice warn small">Prototip: kayıt yalnızca bu cihazda tutulur ve kimlik/diploma doğrulaması yapılmaz. Gerçek kullanımda doğrulanmış hesap ve sunucu gerekir.</p>
          <div className="field"><label>Ad soyad</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="doc-name" autoComplete="name" required /></div>
          <div className="field"><label>Uzmanlık</label><input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} data-testid="doc-specialty" /></div>
          <div className="field"><label>İlgi alanı (hastalar görür)</label><input value={form.focus} onChange={(e) => setForm({ ...form, focus: e.target.value })} placeholder="Örn. Diz ve kalça cerrahisi" data-testid="doc-focus" /></div>
          <div className="field"><label>PIN (4–8 hane)</label><input type="password" inputMode="numeric" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} data-testid="doc-pin" autoComplete="new-password" /></div>
          <div className="field"><label>PIN tekrar</label><input type="password" inputMode="numeric" value={form.pin2} onChange={(e) => setForm({ ...form, pin2: e.target.value })} data-testid="doc-pin2" autoComplete="new-password" /></div>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="row">
            <button type="button" className="ghost" onClick={() => setMode('list')}>Vazgeç</button>
            <button className="primary" type="submit" data-testid="doc-register-submit">Kaydol ve giriş yap</button>
          </div>
        </form>
      </div>
    );
  }
  if (typeof mode === 'object') {
    const d = allDoctors().find((x) => x.id === mode.pinFor);
    return (
      <div className="stack" style={{ maxWidth: 420, margin: '0 auto' }}>
        <form className="card stack" onSubmit={submitPin}>
          <h1>{d?.name}</h1>
          <div className="field"><label>PIN</label><input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} autoFocus data-testid="doc-login-pin" /></div>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="row">
            <button type="button" className="ghost" onClick={() => setMode('list')}>Geri</button>
            <button className="primary" type="submit" data-testid="doc-login-submit">Giriş</button>
          </div>
        </form>
      </div>
    );
  }
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="card">
        <h1>Doktor girişi</h1>
        <p className="muted">Demo hesaplardan biriyle giriş yapın ya da bu cihazda yeni doktor kaydı oluşturun. Her doktor yalnızca kendi hastalarını, programlarını ve bildirimlerini görür. Demo hastalar kurgusaldır.</p>
      </div>
      {allDoctors().map((d) => (
        <DoctorCard key={d.id} d={d} onClick={() => choose(d.id)} testId={`login-${d.id}`} cta={isRegistered(d.id) ? 'PIN ile giriş →' : 'Giriş →'} />
      ))}
      <button onClick={() => setMode('register')} data-testid="doctor-register">+ Yeni doktor kaydı</button>
    </div>
  );
}

export function logoutDoctor() {
  setUiSession({ ...getUiSession(), doctor: false, doctorId: undefined });
}
