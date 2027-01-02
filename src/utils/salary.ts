import { FinanceData, IncomeSource, Transaction } from '../types';
import { convertCurrency, shiftMonth } from './format';
import { hasContent } from './merge';

/** Sueldos que se agregan solos el día de pago. Solo los mensuales y quincenales tienen día fijo. */
export const canAuto = (frequency: IncomeSource['frequency']): boolean => frequency === 'monthly' || frequency === 'biweekly';

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/** Días de pago de un mes. El 30 en febrero es el último día del mes. */
export function payDates(src: IncomeSource, month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return [...new Set(src.payDays.map((d) => `${month}-${String(Math.min(d, last)).padStart(2, '0')}`))].sort();
}

/** Próximo día de pago, contando desde «from» inclusive. */
export function nextPayDate(src: IncomeSource, from: string): string | undefined {
  const month = from.slice(0, 7);
  return [...payDates(src, month), ...payDates(src, shiftMonth(month, 1))].find((d) => d >= from);
}

/** Día(s) de pago en palabras. */
export const payDaysLabel = (days: number[]): string =>
  days.length === 1 && days[0] >= 31 ? 'Fin de mes' : `Días: ${days.join(', ')}`;

/**
 * Una sola vez: los sueldos que ya estaban anotados pasan a cobrarse solos desde enero de 2027.
 * Los mensuales, a fin de mes; los quincenales conservan sus días. Después, cada quien los cambia desde su tarjeta.
 */
export function activateSalaries(data: FinanceData): FinanceData {
  if (data.settings.salariesAuto || !hasContent(data)) return data;
  return {
    ...data,
    settings: { ...data.settings, salariesAuto: true },
    incomeSources: data.incomeSources.map((s) =>
      s.categoryId !== 'cat_salary' || !s.active || s.autoFrom || !canAuto(s.frequency)
        ? s
        : { ...s, autoFrom: '2026-12-31', payDays: s.frequency === 'monthly' ? [31] : s.payDays }
    ),
  };
}

/** Agrega los sueldos cuyo día ya llegó. Devuelve los mismos datos si no toca ninguno. */
export function settleSalaries(
  data: FinanceData,
  today: string,
  apply: (accounts: FinanceData['accounts'], tx: Transaction, factor: 1 | -1) => FinanceData['accounts']
): FinanceData {
  let out = data;
  for (const src of data.incomeSources) {
    if (!src.autoFrom || !src.active || !canAuto(src.frequency)) continue;
    const due: string[] = [];
    for (let m = src.autoFrom.slice(0, 7); m <= today.slice(0, 7); m = shiftMonth(m, 1))
      due.push(...payDates(src, m).filter((d) => d > src.autoFrom! && d <= today));
    if (!due.length) continue;
    for (const date of due) {
      // Mismo código en todos los equipos: dos que abran a la vez no lo suman doble
      const id = `auto_${src.id}_${date}`;
      const done = out.transactions.some(
        (t) => t.id === id || (t.type === 'income' && t.incomeSourceId === src.id && t.date >= addDays(date, -5) && t.date <= addDays(date, 5))
      );
      if (done) continue;
      const acc = out.accounts.find((a) => a.id === src.accountId) || out.accounts[0];
      if (!acc) continue;
      const tx: Transaction = {
        id,
        type: 'income',
        amount: convertCurrency(src.amount, src.currency, acc.currency, out.settings),
        currency: acc.currency,
        categoryId: src.categoryId,
        accountId: acc.id,
        description: src.name,
        date,
        incomeSourceId: src.id,
        createdAt: `${date}T12:00:00.000Z`,
      };
      out = { ...out, accounts: apply(out.accounts, tx, 1), transactions: [tx, ...out.transactions] };
    }
    const last = due[due.length - 1];
    out = {
      ...out,
      incomeSources: out.incomeSources.map((s) =>
        s.id === src.id ? { ...s, autoFrom: last, lastReceivedDate: s.lastReceivedDate && s.lastReceivedDate > last ? s.lastReceivedDate : last } : s
      ),
    };
  }
  return out;
}
