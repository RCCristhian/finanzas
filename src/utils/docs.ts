import { Doc, DocKind } from '../types';

export const DOC_KINDS: Array<{ id: DocKind; label: string; icon: string; remind: number; hint: string }> = [
  { id: 'warranty', label: 'Garantía', icon: '🧾', remind: 30, hint: 'Ej. Laptop, refrigeradora' },
  { id: 'id', label: 'Documento', icon: '🪪', remind: 60, hint: 'Ej. DNI, pasaporte, brevete' },
  { id: 'insurance', label: 'Seguro', icon: '🛡️', remind: 30, hint: 'Ej. SOAT, seguro de salud' },
  { id: 'domain', label: 'Dominio o web', icon: '🌐', remind: 30, hint: 'Ej. mi página web' },
  { id: 'license', label: 'Licencia', icon: '🔑', remind: 30, hint: 'Ej. programa, antivirus' },
  { id: 'other', label: 'Otro', icon: '📄', remind: 30, hint: 'Ej. contrato de alquiler' },
];

export const kindOf = (d: Pick<Doc, 'kind'>) => DOC_KINDS.find((k) => k.id === d.kind) || DOC_KINDS[DOC_KINDS.length - 1];

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
export const daysLeft = (d: Pick<Doc, 'expires'>, today: string): number => dayNumber(d.expires) - dayNumber(today);

export type DocState = 'expired' | 'soon' | 'ok';
export const docState = (d: Doc, today: string): DocState => {
  const left = daysLeft(d, today);
  return left < 0 ? 'expired' : left <= d.remindDays ? 'soon' : 'ok';
};

/** «Vence mañana», «Vence en 3 meses», «Venció hace 5 días». */
export function leftText(d: Pick<Doc, 'expires'>, today: string): string {
  const n = daysLeft(d, today);
  const abs = Math.abs(n);
  const many = (v: number, one: string, more: string) => `${v} ${v === 1 ? one : more}`;
  const span = abs < 60 ? many(abs, 'día', 'días') : abs < 730 ? many(Math.floor(abs / 30.44), 'mes', 'meses') : many(Math.floor(abs / 365.25), 'año', 'años');
  return n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : n > 0 ? `Vence en ${span}` : n === -1 ? 'Venció ayer' : `Venció hace ${span}`;
}

/** La compra más la duración. Del 31 se pasa al último día del mes, no al siguiente. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + months + 1, 0);
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last.getDate())).padStart(2, '0')}`;
}
