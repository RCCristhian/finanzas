import { Account, Currency, FinanceData } from '../types';
import { convertCurrency, roundMoney } from './format';

/** Lo que se tiene, sin mezclar monedas: los dólares van aparte hasta que se cambian. */
export interface Worth {
  /** En la moneda principal, ya sin las deudas. */
  main: number;
  assets: number;
  debts: number;
  /** Lo que hay en otras monedas. Vacío si no hay. */
  other: { currency: Currency; amount: number }[];
}

export function worthOf(data: FinanceData, accounts: Account[] = data.accounts): Worth {
  const primary = data.settings.primaryCurrency;
  const toMain = (n: number, cur: Currency) => convertCurrency(n, cur, primary, data.settings);
  const other = new Map<Currency, number>();
  let assets = 0;
  let debts = 0;
  for (const a of accounts) {
    if (a.includeInNetWorth === false) continue;
    if (a.type === 'credit_card') debts += toMain(a.balance, a.currency);
    else if (a.currency === primary) assets += a.balance;
    else other.set(a.currency, (other.get(a.currency) || 0) + a.balance);
  }
  for (const d of data.debts)
    if (d.direction === 'i_owe') debts += toMain(Math.max(0, d.totalAmount - d.paidAmount), d.currency);
  return {
    main: roundMoney(assets - debts),
    assets: roundMoney(assets),
    debts: roundMoney(debts),
    other: [...other].map(([currency, amount]) => ({ currency, amount: roundMoney(amount) })).filter((x) => Math.abs(x.amount) >= 0.01),
  };
}
