import { Account, FinanceData, Transaction } from '../types';
import { roundMoney } from './format';

/** Ingresos en otra moneda que todavía se pueden cambiar a la principal. */
export function leftToExchange(tx: Transaction, data: FinanceData): number {
  if (tx.type !== 'income' || tx.currency === data.settings.primaryCurrency) return 0;
  const done = data.transactions.reduce((a, t) => (t.exchangeOf === tx.id ? a + t.amount : a), 0);
  return Math.max(0, roundMoney(tx.amount - done));
}

/** Cuentas a donde puede entrar el cambio. */
export const exchangeTargets = (data: FinanceData): Account[] =>
  data.accounts.filter((a) => a.currency === data.settings.primaryCurrency && a.type !== 'credit_card');

/** El cambio: sale de la cuenta en dólares y entra en soles, con la tasa que dieron. */
export function exchangeTx(tx: Transaction, amount: number, rate: number, toAccountId: string, date: string): Omit<Transaction, 'id' | 'createdAt'> {
  return {
    type: 'transfer',
    amount: roundMoney(amount),
    currency: tx.currency,
    toAmount: roundMoney(amount * rate),
    categoryId: '',
    accountId: tx.accountId,
    toAccountId,
    description: `Cambio: ${tx.description}`,
    date,
    notes: `Tasa ${rate}`,
    exchangeOf: tx.id,
  };
}
