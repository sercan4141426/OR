import { useEffect } from 'react';
import type { Patient } from '../../data/models';
import { PROGRAM_STATUS_LABELS } from '../../data/models';
import { activeProgram, effectiveWeek } from '../../data/programs';
import { getDoctor } from '../../data/doctors';
import { store } from '../appStore';
import { fmtDate } from '../format';
import { assistant } from '../../platform/assistant';
import { DoctorAvatar } from './DoctorAvatar';

/** Current doctor-approved week: targets, safety limits and instructions. */
export function ProgramWeekCard({ patient }: { patient: Patient }) {
  const prog = activeProgram(store, patient.id);
  if (!prog) return null;
  const { plan, calendar, waitingApproval } = effectiveWeek(prog, patient.surgeryDate);
  return (
    <div className="card" data-testid="program-week">
      <div className="row between">
        <h2 style={{ margin: 0 }}>Programınız · {plan.week}. hafta</h2>
        <span className="badge good">{PROGRAM_STATUS_LABELS[prog.status]} · sürüm {prog.version}</span>
      </div>
      {prog.demo && <p className="small muted" style={{ margin: '4px 0' }}>Değerler demo amaçlıdır; doktorunuz onaylamıştır, klinik öneri değildir.</p>}
      <div className="kpis" style={{ marginTop: 8 }}>
        {plan.targetFlexion && <div className="kpi"><div className="v" data-testid="target-flexion">{plan.targetFlexion[0]}–{plan.targetFlexion[1]}°</div><div className="l">Hedef fleksiyon</div></div>}
        {plan.targetExtension !== undefined && <div className="kpi"><div className="v">{plan.targetExtension}°</div><div className="l">Hedef ekstansiyon</div></div>}
        {plan.targetAbduction !== undefined && <div className="kpi"><div className="v">{plan.targetAbduction}°</div><div className="l">Hedef abdüksiyon</div></div>}
        {plan.romMax !== undefined && <div className="kpi"><div className="v">≤ {plan.romMax}°</div><div className="l">Güvenlik sınırı</div></div>}
      </div>
      <ul className="instr" style={{ marginTop: 8 }}>
        {plan.weightBearing && <li><strong>Yük verme:</strong> {plan.weightBearing}</li>}
        {plan.allowed && <li><strong>İzin verilen:</strong> {plan.allowed}</li>}
        {plan.forbidden && <li><strong>Yasak:</strong> {plan.forbidden}</li>}
        {plan.doctorNotes && <li><strong>Doktor notu:</strong> {plan.doctorNotes}</li>}
      </ul>
      {waitingApproval && <p className="notice" style={{ marginTop: 8 }}>Takvime göre {calendar}. haftadasınız; bir sonraki aşamaya geçiş doktorunuzun onayını bekliyor. Mevcut hedeflerinizle devam edin.</p>}
      <p className="small muted">Hedefe ulaşamazsanız zorlamayın; ağrı artarsa durun.</p>
    </div>
  );
}

/** Patient inbox: doctor messages and automatic notifications are clearly separated. */
export function PatientMessages({ patient }: { patient: Patient }) {
  const msgs = store.listMessages(patient.id, 'patient');
  const doctor = getDoctor(patient.doctorId);
  useEffect(() => {
    const unread = msgs.filter((m) => !m.read).map((m) => m.id);
    if (unread.length) {
      const t = setTimeout(() => store.markRead(unread), 2500);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs.length]);
  if (!msgs.length) return null;
  return (
    <div className="card" data-testid="patient-messages">
      <h2>Mesajlar ve bildirimler</h2>
      {msgs.slice(0, 12).map((m) => (
        <div key={m.id} className={`msg-item ${m.from} ${m.read ? '' : 'unread'}`} data-testid={m.from === 'doctor' ? 'doctor-message' : 'system-message'}>
          <div className="meta">
            <span>
              {m.from === 'doctor' ? (
                <>
                  {doctor && <DoctorAvatar d={doctor} size={18} />} 🩺 Doktorunuzdan · {doctor?.name ?? ''}
                </>
              ) : (
                '🔔 Otomatik bildirim'
              )}
            </span>
            <span>{fmtDate(m.createdAt)}</span>
          </div>
          <div>{m.text}</div>
          {m.from === 'doctor' && (
            <button className="linkish" onClick={() => (assistant.active ? assistant.say({ text: `Doktorunuzun mesajı: ${m.text}`, priority: 2 }) : void assistant.activate().then(() => assistant.say({ text: `Doktorunuzun mesajı: ${m.text}`, priority: 2 })))}>🔊 Sesli oku</button>
          )}
        </div>
      ))}
      <p className="small muted">“Doktorunuzdan” mesajları doktorunuz yazmıştır; “Otomatik bildirim”ler uygulama tarafından oluşturulur.</p>
    </div>
  );
}
