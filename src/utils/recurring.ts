import { AppSettings, Bill, BillFrequency } from '../types';
import { convertCurrency, getTodayISO, roundMoney, shiftMonth } from './format';

/** Los tres grupos en los que se reparte el gasto de cada mes. */
export type RecurringGroup = 'subs' | 'fixed' | 'cuotas';

export const GROUPS: Array<{ id: RecurringGroup; label: string; one: string; many: string; color: string }> = [
  { id: 'subs', label: 'Suscripciones', one: 'suscripción', many: 'suscripciones', color: 'var(--violet)' },
  { id: 'fixed', label: 'Gastos fijos', one: 'gasto fijo', many: 'gastos fijos', color: 'var(--warn)' },
  { id: 'cuotas', label: 'Cuotas', one: 'compra en cuotas', many: 'compras en cuotas', color: 'var(--blue)' },
];

export const isInstallmentBill = (b: Bill): boolean =>
  typeof b.remainingInstallments === 'number' && b.remainingInstallments > 0;

export const groupOf = (b: Bill): RecurringGroup =>
  isInstallmentBill(b) ? 'cuotas' : b.categoryId === 'cat_subscriptions' ? 'subs' : 'fixed';

export function toMonthlyEquivalent(amount: number, frequency: BillFrequency): number {
  if (frequency === 'weekly') return (amount * 52) / 12;
  if (frequency === 'biweekly') return (amount * 24) / 12;
  if (frequency === 'monthly') return amount;
  if (frequency === 'bimonthly') return amount / 2;
  if (frequency === 'yearly') return amount / 12;
  return 0;
}

export interface MonthlySummary {
  total: number;
  amount: Record<RecurringGroup, number>;
  count: Record<RecurringGroup, number>;
  /** Lo que falta pagar en total de todas las compras en cuotas. */
  cuotasLeft: number;
}

export function summarizeMonthly(bills: Bill[], settings: AppSettings): MonthlySummary {
  const amount = { subs: 0, fixed: 0, cuotas: 0 };
  const count = { subs: 0, fixed: 0, cuotas: 0 };
  let cuotasLeft = 0;
  for (const b of bills) {
    if (b.status !== 'pending' || b.frequency === 'once') continue;
    const base = convertCurrency(b.amount, b.currency, settings.primaryCurrency, settings);
    const g = groupOf(b);
    amount[g] += toMonthlyEquivalent(base, b.frequency);
    count[g] += 1;
    if (g === 'cuotas') cuotasLeft += base * (b.remainingInstallments || 0);
  }
  amount.subs = roundMoney(amount.subs);
  amount.fixed = roundMoney(amount.fixed);
  amount.cuotas = roundMoney(amount.cuotas);
  return {
    total: roundMoney(amount.subs + amount.fixed + amount.cuotas),
    amount,
    count,
    cuotasLeft: roundMoney(cuotasLeft),
  };
}

export interface ForecastMonth {
  ym: string;
  amount: Record<RecurringGroup, number>;
  total: number;
  finishing: string[];
}

const monthDiff = (from: string, to: string): number => {
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};

export function forecastMonths(bills: Bill[], settings: AppSettings, months = 6): ForecastMonth[] {
  const active = bills.filter((b) => b.status === 'pending' && b.frequency !== 'once');
  const today = getTodayISO().slice(0, 7);
  const first = active.map((b) => b.dueDate.slice(0, 7)).sort()[0] || today;
  const start = first > today ? first : today;

  return Array.from({ length: months }, (_, i) => {
    const ym = shiftMonth(start, i);
    const amount = { subs: 0, fixed: 0, cuotas: 0 };
    const finishing: string[] = [];
    for (const b of active) {
      const base = convertCurrency(b.amount, b.currency, settings.primaryCurrency, settings);
      const g = groupOf(b);
      // Un pago vencido se cuenta en el primer mes que se muestra.
      const due = b.dueDate.slice(0, 7) < start ? start : b.dueDate.slice(0, 7);
      if (g === 'cuotas') {
        const diff = monthDiff(due, ym);
        const left = b.remainingInstallments || 0;
        if (diff >= 0 && diff < left) {
          amount.cuotas += base;
          if (diff === left - 1) finishing.push(b.name);
        }
        continue;
      }
      const step = b.frequency === 'yearly' ? 12 : b.frequency === 'bimonthly' ? 2 : 0;
      if (step) {
        // Si está vencido se debe en el primer mes, y los siguientes siguen en su fecha de siempre.
        const diff = monthDiff(b.dueDate.slice(0, 7), ym);
        const overdue = ym === start && b.dueDate.slice(0, 7) < start;
        if (overdue || (diff >= 0 && diff % step === 0)) amount[g] += base;
      } else if (monthDiff(due, ym) >= 0) {
        amount[g] += toMonthlyEquivalent(base, b.frequency);
      }
    }
    return { ym, amount, total: roundMoney(amount.subs + amount.fixed + amount.cuotas), finishing };
  });
}
