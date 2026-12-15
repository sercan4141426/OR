import { useRef, useState } from 'react';
import { store, useStoreData, setUiSession, getUiSession } from '../appStore';
import { go } from '../router';
import { adherence } from '../../data/analytics';
import { parseImport } from '../../data/transfer';
import { seedDemo } from '../../data/demo';
import { shareOrDownload } from '../../platform';
import { fmtDate, pct, sideLabel } from '../format';
import type { SideSetting } from '../../core/types';

export function DoctorDashboard() {
  useStoreData();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const patients = store.listPatients().filter((p) => p.name.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    let total = { patients: 0, assignments: 0, sessions: 0 };
    try {
      for (const f of files) {
        const r = store.merge(parseImport(await f.text()));
        total = { patients: total.patients + r.patients, assignments: total.assignments + r.assignments, sessions: total.sessions + r.sessions };
      }
      setMsg(`İçe aktarıldı: ${total.patients} yeni hasta, ${total.sessions} yeni seans, ${total.assignments} yeni egzersiz.`);
    } catch (err) {
      setMsg('İçe aktarma hatası: ' + (err as Error).message);
    }
    e.target.value = '';
  };

  const backup = () => {
    const snap = store.snapshot();
    void shareOrDownload(`orthorehab-yedek-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...snap, settings: {} }, null, 1));
  };

  return (
    <div className="stack">
      <div className="row between">
        <h1>Hastalarım</h1>
        <div className="row">
          <button className="ghost" onClick={() => { setUiSession({ ...getUiSession(), doctor: false }); go(''); }}>Kilitle</button>
          <button className="primary" onClick={() => setAdding(true)} data-testid="add-patient">+ Hasta ekle</button>
        </div>
      </div>
      {adding && <NewPatientForm onDone={(id) => { setAdding(false); if (id) go(`doctor/patient/${id}`); }} />}
      <div className="card">
        <input placeholder="Hasta ara…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hasta ara" />
        <ul className="list" style={{ marginTop: 8 }}>
          {patients.length === 0 && <li className="muted">Kayıtlı hasta yok. "Hasta ekle" ile başlayın ya da demo verisi yükleyin.</li>}
          {patients.map((p) => {
            const sessions = store.listSessions(p.id);
            const adh = adherence(sessions, store.listAssignments(p.id));
            const last = sessions[0];
            const lowAdh = adh !== null && adh < 0.5;
            return (
              <li key={p.id}>
                <a href={`#/doctor/patient/${p.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }} data-testid="patient-row">
                  <div className="row between">
                    <strong>{p.name}</strong>
                    <span className={`badge ${adh === null ? '' : lowAdh ? 'bad' : 'good'}`}>Uyum {pct(adh)}</span>
                  </div>
                  <div className="muted small">
                    {p.diagnosis} · {sideLabel(p.affectedSide)} · Kod {p.accessCode}
                  </div>
                  <div className="muted small">Son seans: {last ? fmtDate(last.startedAt) : '—'}</div>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="card">
        <h2>Veri aktarımı</h2>
        <p className="muted small">Hastaların gönderdiği sonuç dosyalarını (.json) içe aktarın. Veriler yalnızca bu cihazda saklanır.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" multiple hidden onChange={onImport} data-testid="import-file" />
        <div className="row">
          <button onClick={() => fileRef.current?.click()}>📥 Sonuç dosyası içe aktar</button>
          <button onClick={backup}>💾 Tüm veriyi yedekle</button>
          {!store.findByAccessCode('DEMO01') && <button onClick={() => { seedDemo(store); setMsg('Demo hasta eklendi.'); }} data-testid="seed-demo">Demo verisi yükle</button>}
        </div>
        {msg && <p className="small" style={{ marginTop: 8 }}>{msg}</p>}
      </div>
    </div>
  );
}

function NewPatientForm({ onDone }: { onDone: (id?: string) => void }) {
  const [name, setName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [surgeryDate, setSurgeryDate] = useState('');
  const [side, setSide] = useState<SideSetting>('right');
  const [notes, setNotes] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const p = store.addPatient({
      name: name.trim(),
      diagnosis: diagnosis.trim(),
      birthYear: birthYear ? Number(birthYear) : undefined,
      surgeryDate: surgeryDate || undefined,
      affectedSide: side,
      notes: notes.trim() || undefined,
    });
    onDone(p.id);
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>Yeni hasta</h2>
      <div className="grid grid-2">
        <div className="field"><label htmlFor="np-name">Ad soyad *</label><input id="np-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="np-dx">Tanı / operasyon</label><input id="np-dx" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Örn. ACL rekonstrüksiyonu" /></div>
        <div className="field"><label htmlFor="np-by">Doğum yılı</label><input id="np-by" type="number" inputMode="numeric" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} /></div>
        <div className="field"><label htmlFor="np-sd">Operasyon tarihi</label><input id="np-sd" type="date" value={surgeryDate} onChange={(e) => setSurgeryDate(e.target.value)} /></div>
        <div className="field">
          <label htmlFor="np-side">Etkilenen taraf</label>
          <select id="np-side" value={side} onChange={(e) => setSide(e.target.value as SideSetting)}>
            <option value="right">Sağ</option><option value="left">Sol</option><option value="bilateral">İki taraf</option>
          </select>
        </div>
        <div className="field"><label htmlFor="np-notes">Notlar</label><input id="np-notes" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      </div>
      <div className="row">
        <button type="button" className="ghost" onClick={() => onDone()}>Vazgeç</button>
        <button className="primary" type="submit" data-testid="save-patient">Kaydet</button>
      </div>
    </form>
  );
}
