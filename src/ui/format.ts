export function fmtDate(iso: string, withTime = true): string {
  const d = new Date(iso);
  return d.toLocaleString('tr-TR', withTime ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' });
}
export function fmtDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
}
export function sideLabel(s: string): string {
  return s === 'left' ? 'Sol' : s === 'right' ? 'Sağ' : 'İki taraf';
}
export function pct(x: number | null | undefined): string {
  return x === null || x === undefined ? '–' : `%${Math.round(x * 100)}`;
}
export function deg(x: number | null | undefined): string {
  return x === null || x === undefined ? '–' : `${Math.round(x)}°`;
}
export function qualityBadge(q: number): 'good' | 'warn' | 'bad' {
  return q >= 75 ? 'good' : q >= 50 ? 'warn' : 'bad';
}
