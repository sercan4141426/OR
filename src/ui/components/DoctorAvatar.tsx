import type { Doctor } from '../../data/models';

/** Generated profile image (initials) – no real photographs are used for demo accounts. */
export function DoctorAvatar({ d, size = 56 }: { d: Doctor; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" role="img" aria-label={`${d.name} profil görseli`} style={{ flex: 'none' }}>
      <circle cx="28" cy="28" r="28" fill={d.color} />
      <circle cx="28" cy="22" r="9" fill="rgba(255,255,255,0.25)" />
      <path d="M12 46c3-9 10-12 16-12s13 3 16 12" fill="rgba(255,255,255,0.25)" />
      <text x="28" y="33" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff" fontFamily="system-ui">{d.initials}</text>
    </svg>
  );
}

export function DoctorCard({ d, selected, onClick, testId, cta }: { d: Doctor; selected?: boolean; onClick?: () => void; testId?: string; cta?: string }) {
  return (
    <button className={`doc-card ${selected ? 'sel' : ''}`} onClick={onClick} data-testid={testId} type="button">
      <DoctorAvatar d={d} />
      <span className="doc-txt">
        <strong>{d.name}</strong>
        <span className="small">{d.specialty}</span>
        <span className="small muted">{d.focus}</span>
        {d.demo && <span className="badge" style={{ marginTop: 4, alignSelf: 'flex-start' }}>Demo hesap{d.id === 'dr-demo' ? ' · kurgusal' : ''}</span>}
      </span>
      {cta && <span className="doc-cta">{cta}</span>}
    </button>
  );
}
