import { PHASES, precautions, GRAFT_LABELS } from '../../core/acl/protocol';
import type { AclStatus } from '../../data/aclProgram';
import type { Patient } from '../../data/models';

export function AclHeader({ patient, status }: { patient: Patient; status: AclStatus }) {
  const weekN = Math.floor(status.week) + 1;
  return (
    <div>
      <p className="muted small" style={{ margin: 0 }}>Ameliyat sonrası</p>
      <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: '2rem', fontWeight: 800 }} data-testid="post-op-day">{status.day}. gün</span>
        <span className="muted">{weekN}. hafta</span>
      </div>
      <strong data-testid="phase-name">{status.phase.name}</strong>
      <div className="phase-bar" aria-hidden>
        {PHASES.map((p) => (
          <div key={p.id} className={p.id < status.phase.id ? 'done' : p.id === status.phase.id ? 'now' : ''} title={p.name} />
        ))}
      </div>
      {patient.acl && (
        <p className="small muted" style={{ margin: 0 }}>
          {patient.affectedSide === 'left' ? 'Sol' : 'Sağ'} diz · {GRAFT_LABELS[patient.acl.graft]}{patient.acl.meniscusRepair ? ' · menisküs onarımı' : ''}
        </p>
      )}
    </div>
  );
}

export function Milestones({ status }: { status: AclStatus }) {
  return (
    <div>
      <h2>Bu fazın hedefleri</h2>
      {status.milestones.map((m) => (
        <div className="milestone" key={m.id} data-testid={`milestone-${m.id}`}>
          <span aria-hidden>{m.met === true ? '✅' : m.met === false ? '⏳' : '◻️'}</span>
          <div>
            <div className="small">{m.label}</div>
            {m.progress !== null && (
              <div className="progress" style={{ marginTop: 4 }}>
                <div style={{ width: `${m.progress * 100}%`, background: m.met ? 'var(--good)' : undefined }} />
              </div>
            )}
          </div>
          <span className="small" style={{ fontWeight: 600 }}>{m.value}</span>
        </div>
      ))}
    </div>
  );
}

export function PhaseGoals({ status }: { status: AclStatus }) {
  return (
    <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
      {status.phase.goals.map((g) => <li key={g} className="small">{g}</li>)}
    </ul>
  );
}

export function Precautions({ patient, status }: { patient: Patient; status: AclStatus }) {
  if (!patient.acl) return null;
  return (
    <div className="notice warn">
      <strong>Dikkat</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {precautions(patient.acl, status.week).map((t) => <li key={t} className="small">{t}</li>)}
      </ul>
    </div>
  );
}
