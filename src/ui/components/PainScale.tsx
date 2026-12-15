interface Props {
  value: number | undefined;
  onChange: (v: number) => void;
  label: string;
}

/** 0-10 Numeric Pain Rating Scale. */
export function PainScale({ value, onChange, label }: Props) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="pain-scale" role="radiogroup" aria-label={label}>
        {Array.from({ length: 11 }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={value === i} className={value === i ? 'sel' : ''} onClick={() => onChange(i)}>
            {i}
          </button>
        ))}
      </div>
      <div className="row between small muted" style={{ marginTop: 4 }}>
        <span>0 = Ağrı yok</span>
        <span>10 = Dayanılmaz</span>
      </div>
    </div>
  );
}
