import { useState } from 'react';
import { allDoctors } from '../../data/doctors';
import { SURGERY_LABELS, type SurgeryType } from '../../data/models';
import { registerPatient } from '../../data/programs';
import { DoctorCard } from '../components/DoctorAvatar';
import { rememberPatient, store } from '../appStore';
import { go } from '../router';
import type { SideSetting } from '../../core/types';

/** First-time patient registration with doctor selection; creates a request in the doctor's panel. */
export function PatientRegister() {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [surgeryType, setSurgeryType] = useState<SurgeryType>('tka');
  const [surgeryDate, setSurgeryDate] = useState(new Date().toISOString().slice(0, 10));
  const [side, setSide] = useState<SideSetting>('right');
  const [doctorId, setDoctorId] = useState('');
  const [err, setErr] = useState('');
  const [consent, setConsent] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !age || !doctorId) return setErr('Lütfen tüm alanları doldurun ve doktorunuzu seçin.');
    const n = Number(age);
    if (!(n >= 12 && n <= 110)) return setErr('Yaşınızı kontrol edin.');
    if (!consent) return setErr('Devam etmek için aydınlatma metnini onaylayın.');
    const p = registerPatient(store, { name, age: n, surgeryType, surgeryDate, side, doctorId });
    rememberPatient(p.id);
    go(`patient/${p.id}`);
  };
  return (
    <form className="stack" onSubmit={submit} style={{ maxWidth: 640, margin: '0 auto' }}>
      <div className="card">
        <h1>Yeni hasta kaydı</h1>
        <p className="muted small">Bu bir demo uygulamadır; gerçek kişisel sağlık bilgilerinizi girmeyin.</p>
        <div className="grid grid-2">
          <div className="field"><label htmlFor="rg-name">Ad soyad</label><input id="rg-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></div>
          <div className="field"><label htmlFor="rg-age">Yaş</label><input id="rg-age" type="number" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} /></div>
          <div className="field">
            <label htmlFor="rg-type">Ameliyat türü</label>
            <select id="rg-type" value={surgeryType} onChange={(e) => setSurgeryType(e.target.value as SurgeryType)}>
              {(Object.keys(SURGERY_LABELS) as SurgeryType[]).map((k) => <option key={k} value={k}>{SURGERY_LABELS[k]}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="rg-date">Ameliyat tarihi</label><input id="rg-date" type="date" value={surgeryDate} onChange={(e) => setSurgeryDate(e.target.value)} /></div>
          <div className="field">
            <label htmlFor="rg-side">Ameliyat edilen taraf</label>
            <select id="rg-side" value={side} onChange={(e) => setSide(e.target.value as SideSetting)}>
              <option value="right">Sağ</option><option value="left">Sol</option><option value="bilateral">İki taraf</option>
            </select>
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Takip eden doktorunuz</h2>
        <div className="stack">
          {allDoctors().map((d) => <DoctorCard key={d.id} d={d} selected={doctorId === d.id} onClick={() => setDoctorId(d.id)} testId={`choose-${d.id}`} cta={doctorId === d.id ? '✓ Seçildi' : 'Seç'} />)}
        </div>
        <details className="consent" style={{ marginTop: 12 }}>
          <summary>Verileriniz nasıl kullanılır? (aydınlatma metni)</summary>
          <ul className="small">
            <li>Girdiğiniz bilgiler ve egzersiz sonuçlarınız <b>yalnızca bu cihazda</b> saklanır; seçtiğiniz doktor bu cihazda veya sizin paylaştığınız dosya/bağlantı ile görür.</li>
            <li>Kamera görüntüsü telefonunuzda işlenir; <b>kaydedilmez ve gönderilmez</b>. Yalnızca eklem noktaları ve açılar saklanır.</li>
            <li>Sesli soru için tarayıcının konuşma tanıma hizmeti kullanılır; Chrome’da ses kaydı Google sunucularına gönderilerek metne çevrilir. İstemezseniz soruları yazarak sorabilirsiniz.</li>
            <li>Verilerinizi istediğiniz zaman doktorunuzdan sildirebilirsiniz. Bu bir araştırma prototipidir; tıbbi cihaz değildir.</li>
          </ul>
        </details>
        <label className="row" style={{ marginTop: 8, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 24, minHeight: 24 }} data-testid="consent" />
          <span className="small">Aydınlatma metnini okudum; sağlık verilerimin rehabilitasyon takibi amacıyla işlenmesine açık rıza veriyorum.</span>
        </label>
        {err && <p className="error" style={{ marginTop: 8 }}>{err}</p>}
        <button className="primary big" type="submit" style={{ marginTop: 12 }} data-testid="register-submit">Kaydı tamamla ve doktoruma gönder</button>
      </div>
    </form>
  );
}
