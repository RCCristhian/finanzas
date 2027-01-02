import { FinanceData } from '../types';
import { roundMoney, shiftMonth } from './format';
import { FreeMonth, freeOfMonth } from './free';

/** Con cuánto se termina un mes: lo que se tiene, más lo que entra, menos lo que sale. */
export interface MonthForecast {
  month: string;
  start: number;
  /** Lo que falta cobrar y pagar. Lo ya cobrado y pagado está dentro de lo que se tiene. */
  income: number;
  fixed: FreeMonth['fixed'];
  /** Gastos sueltos que todavía se esperan: comida, pasajes, salidas. */
  daily: number;
  out: number;
  end: number;
}

export interface Forecast {
  months: [MonthForecast, MonthForecast];
  /** Gastos sueltos ya anotados este mes. */
  spent: number;
  /** Gasto suelto de un mes normal, y si lo escribió la persona. */
  usual: number;
  own: boolean;
}

/** Gasto suelto normal: el promedio de los últimos meses completos, o lo de este mes si ya lo pasó. */
export function usualDaily(data: FinanceData, month: string, today: string): number {
  const first = data.transactions.reduce((a, t) => (t.date < a ? t.date : a), '9999');
  const full = [1, 2, 3].map((n) => shiftMonth(month, -n)).filter((m) => first <= `${m}-03`);
  const average = full.length ? full.reduce((a, m) => a + freeOfMonth(data, m, today).other, 0) / full.length : 0;
  return roundMoney(Math.max(average, freeOfMonth(data, month, today).other));
}

export function forecast(data: FinanceData, netWorth: number, today: string): Forecast {
  const month = today.slice(0, 7);
  const spent = freeOfMonth(data, month, today).other;
  const own = typeof data.settings.dailyEstimate === 'number';
  const usual = own ? data.settings.dailyEstimate! : usualDaily(data, month, today);
  const build = (key: string, start: number, daily: number): MonthForecast => {
    const income = freeOfMonth(data, key, today).coming;
    // Sin movimientos queda solo lo que falta pagar
    const { fixed } = freeOfMonth({ ...data, transactions: [] }, key, today);
    const out = roundMoney(fixed.subs + fixed.fixed + fixed.cuotas + daily);
    return { month: key, start: roundMoney(start), income, fixed, daily, out, end: roundMoney(start + income - out) };
  };
  const a = build(month, netWorth, roundMoney(Math.max(0, usual - spent)));
  return { months: [a, build(shiftMonth(month, 1), a.end, usual)], spent, usual, own };
}
