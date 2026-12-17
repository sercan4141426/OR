import { useState } from 'react';
import { rememberPatient, rememberedPatient, store, useStoreData } from '../appStore';
import { seedDemo } from '../../data/demo';
import { go } from '../router';

export function PatientLogin() {
  useStoreData();
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const last = rememberedPatient();
  const lastPatient = last ? store.getPatient(last) : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = store.findByAccessCode(code);
    if (!p) {
      setErr('Bu koda ait hasta bulunamadı. Doktorunuzun gönderdiği program bağlantısını açtığınızdan emin olun.');
      return;
    }
    rememberPatient(p.id);
    go(`patient/${p.id}`);
  };

  const demo = () => {
    const existing = store.findByAccessCode('DEMO01');
    const id = existing?.id ?? seedDemo(store);
    rememberPatient(id);
    go(`patient/${id}`);
  };

  return (
    <div className="stack">
      {lastPatient && (
        <div className="card">
          <p className="muted small">Kayıtlı profil</p>
          <h2>{lastPatient.name}</h2>
          <button className="primary big" onClick={() => go(`patient/${lastPatient.id}`)} data-testid="continue-patient">Devam et</button>
        </div>
      )}
      <div className="card">
        <h2>İlk kez mi kullanıyorsunuz?</h2>
        <p className="muted small">Kaydolun ve sizi takip eden doktorunuzu seçin. Doktorunuz onayladıktan sonra kişisel programınız başlar.</p>
        <button className="primary big" onClick={() => go('patient/register')} data-testid="patient-register">Yeni hasta kaydı</button>
      </div>
      <form className="card" onSubmit={submit}>
        <h2>Hasta girişi</h2>
        <p className="muted">Doktorunuzun size verdiği 6 haneli erişim kodunu girin ya da doktorunuzun gönderdiği program bağlantısını bu cihazda açın.</p>
        <div className="field">
          <label htmlFor="code">Erişim kodu</label>
          <input id="code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(''); }} placeholder="ÖRN. K7M2PQ" maxLength={6} autoCapitalize="characters" autoComplete="off" />
        </div>
        {err && <p className="error">{err}</p>}
        <button className="primary big" type="submit" disabled={code.trim().length < 6}>Giriş</button>
      </form>
      <div className="card">
        <h3>Denemek mi istiyorsunuz?</h3>
        <p className="muted small">Kurgusal bir demo hasta ve sentetik egzersiz geçmişi oluşturulur.</p>
        <button onClick={demo} data-testid="demo-patient">Demo hasta ile dene</button>
      </div>
    </div>
  );
}
