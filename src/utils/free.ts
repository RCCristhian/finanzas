import { Bill, FinanceData, IncomeSource } from '../types';
import { addPeriodToDate, convertCurrency, roundMoney } from './format';
import { groupOf, RecurringGroup } from './recurring';
import { addDays, canAuto, payDates } from './salary';

/**
 * Cuánto queda libre en un mes cuando ya entró el sueldo y ya se pagó lo fijo.
 * Lo usan el Resumen y el círculo de acyz.space: las dos páginas dan siempre el mismo número.
 */
export interface FreeMonth {
  /** Lo que ya entró y lo que falta que entre este mes. */
  got: number;
  coming: number;
  /** Próximo cobro que falta este mes. */
  nextPay?: { name: string; date: string };
  /** Todo el mes, pagado o por pagar. */
  fixed: Record<RecurringGroup, number>;
  /** De lo anterior, lo que todavía falta pagar. */
  unpaid: number;
  /** Lo demás que ya se gastó. */
  other: number;
  free: number;
}

/** Fechas de un pago que caen en el mes. Lo vencido cuenta en el mes actual. */
function datesIn(b: Bill, month: string, isNow: boolean): number {
  let date = b.dueDate;
  let n = 0;
  const cuotas = groupOf(b) === 'cuotas' ? b.remainingInstallments || 0 : Infinity;
  for (let i = 0; i < 600 && i < cuotas && date.slice(0, 7) <= month; i++) {
    if (isNow || date.slice(0, 7) === month) n++;
    if (b.frequency === 'once') break;
    date = addPeriodToDate(date, b.frequency);
  }
  return n;
}

/** Días de pago del mes que aún no se cobraron. */
function payDaysLeft(s: IncomeSource, data: FinanceData, month: string): string[] {
  const got = data.transactions.filter((t) => t.type === 'income' && t.incomeSourceId === s.id);
  const dates = payDates(s, month);
  // Igual que el cobro automático: un ingreso a menos de 5 días de la fecha es ese mismo sueldo
  if (s.autoFrom)
    return dates.filter((d) => d > s.autoFrom! && !got.some((t) => t.date >= addDays(d, -5) && t.date <= addDays(d, 5)));
  return dates.slice(got.filter((t) => t.date.startsWith(month)).length);
}

export function freeOfMonth(data: FinanceData, month: string, today: string): FreeMonth {
  const main = data.settings.primaryCurrency;
  const toMain = (n: number, cur: FinanceData['settings']['primaryCurrency']) => convertCurrency(n, cur, main, data.settings);
  const isNow = month === today.slice(0, 7);
  const fixed = { subs: 0, fixed: 0, cuotas: 0 };
  const bills = new Map(data.bills.map((b) => [b.id, b]));
  let got = 0;
  let coming = 0;
  let unpaid = 0;
  let other = 0;
  let nextPay: FreeMonth['nextPay'];

  for (const t of data.transactions) {
    if (!t.date.startsWith(month)) continue;
    const v = toMain(t.amount, t.currency);
    if (t.type === 'income') got += v;
    else if (t.type === 'expense') {
      if (!t.billId) other += v;
      else {
        const b = bills.get(t.billId);
        const group = b?.totalInstallments || typeof b?.remainingInstallments === 'number'
          ? 'cuotas'
          : t.categoryId === 'cat_subscriptions' ? 'subs' : 'fixed';
        fixed[group] += v;
      }
    }
  }
  for (const b of data.bills) {
    if (b.status !== 'pending') continue;
    const v = toMain(b.amount, b.currency) * datesIn(b, month, isNow);
    fixed[groupOf(b)] += v;
    unpaid += v;
  }
  for (const s of data.incomeSources) {
    if (!s.active) continue;
    if (canAuto(s.frequency)) {
      for (const date of payDaysLeft(s, data, month)) {
        coming += toMain(s.amount, s.currency);
        if (!nextPay || date < nextPay.date) nextPay = { name: s.name, date };
      }
    } else if (s.frequency === 'weekly') {
      const had = data.transactions
        .filter((t) => t.incomeSourceId === s.id && t.type === 'income' && t.date.startsWith(month))
        .reduce((a, t) => a + toMain(t.amount, t.currency), 0);
      coming += Math.max(0, (toMain(s.amount, s.currency) * 52) / 12 - had);
    }
  }
  const out = fixed.subs + fixed.fixed + fixed.cuotas + other;
  return {
    got: roundMoney(got),
    coming: roundMoney(coming),
    nextPay,
    fixed: { subs: roundMoney(fixed.subs), fixed: roundMoney(fixed.fixed), cuotas: roundMoney(fixed.cuotas) },
    unpaid: roundMoney(unpaid),
    other: roundMoney(other),
    free: roundMoney(got + coming - out),
  };
}
