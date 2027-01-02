import { Currency, AppSettings } from '../types';

export const CURRENCY_META: Record<
  Currency,
  { symbol: string; name: string; locale: string }
> = {
  PEN: { symbol: 'S/', name: 'Soles peruanos', locale: 'es-PE' },
  USD: { symbol: '$', name: 'Dólares (USD)', locale: 'en-US' },
  COP: { symbol: '$', name: 'Pesos colombianos', locale: 'es-CO' },
  MXN: { symbol: '$', name: 'Pesos mexicanos', locale: 'es-MX' },
  EUR: { symbol: '€', name: 'Euros', locale: 'es-ES' },
};

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  settings: AppSettings
): number {
  if (from === to) return roundMoney(amount);
  const fromRate = settings.ratesPerUsd[from] || 1;
  const toRate = settings.ratesPerUsd[to] || 1;
  const inUsd = amount / fromRate;
  return roundMoney(inUsd * toRate);
}

export function formatMoney(
  amount: number,
  currency: Currency = 'PEN',
  privacyMode = false,
  compact = false
): string {
  const sym = CURRENCY_META[currency]?.symbol ?? 'S/';
  if (privacyMode) return `${sym}\u00A0••••`;

  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  if (compact && abs >= 1000000) {
    return `${sign}${sym}\u00A0${(abs / 1000000).toFixed(2)}M`;
  }
  if (compact && abs >= 10000) {
    return `${sign}${sym}\u00A0${(abs / 1000).toFixed(1)}k`;
  }

  const formatted = new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);

  return `${sign}${sym}\u00A0${formatted}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7); // YYYY-MM
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, 1);
  const label = date.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    ...(y !== new Date().getFullYear() && { year: 'numeric' }),
  });
}

/** «Ene», o «Dic 26» si es de otro año. */
export function formatShortMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
  const year = y === new Date().getFullYear() ? '' : ` ${String(y).slice(-2)}`;
  return label.charAt(0).toUpperCase() + label.slice(1) + year;
}

export function formatFullDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function addPeriodToDate(
  isoDate: string,
  frequency: 'once' | 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'yearly'
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  // Del 31 de enero se pasa al 28 de febrero, no al 3 de marzo.
  const addMonths = (n: number) => {
    const lastDay = new Date(y, m - 1 + n + 1, 0).getDate();
    date.setFullYear(y, m - 1 + n, Math.min(d, lastDay));
  };
  if (frequency === 'weekly') date.setDate(date.getDate() + 7);
  else if (frequency === 'biweekly') date.setDate(date.getDate() + 15);
  else if (frequency === 'monthly') addMonths(1);
  else if (frequency === 'bimonthly') addMonths(2);
  else if (frequency === 'yearly') addMonths(12);

  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  const nd = String(date.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysUntil(isoDate: string): number {
  const today = getTodayISO();
  const [ty, tm, td] = today.split('-').map(Number);
  const [y, m, d] = isoDate.split('-').map(Number);
  const t0 = new Date(ty, tm - 1, td).getTime();
  const t1 = new Date(y, m - 1, d).getTime();
  return Math.round((t1 - t0) / 86400000);
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
