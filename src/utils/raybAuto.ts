import type { RaybPart } from '../services/rayb';
import { Account, FinanceData, Transaction } from '../types';
import { convertCurrency, roundMoney } from './format';

/** Desde aquí los retiros se suman solos. Los del día anterior se ofrecen con botones. */
const AUTO_SINCE = '2027-01-02';
const SINCE = '2027-01-01';

type Apply = (accounts: FinanceData['accounts'], tx: Transaction, factor: 1 | -1) => FinanceData['accounts'];

/** Mismo código en todos los equipos: un retiro nunca se suma dos veces. */
export const raybTxId = (p: RaybPart): string => `rayb_${p.id}`;

const USD_ACCOUNT: Account = {
  id: 'acc_savings_usd',
  name: 'Dólares',
  type: 'savings',
  currency: 'USD',
  balance: 0,
  color: '#06b6d4',
  icon: '💵',
  includeInNetWorth: true,
};

/** La cuenta de esa moneda. Si no hay una en dólares, se agrega (misma en todos los equipos). */
function withAccount(data: FinanceData, currency: RaybPart['cur']): { data: FinanceData; account?: Account } {
  const fits = data.accounts.filter((a) => a.currency === currency && a.type !== 'credit_card');
  const account = (currency === 'USD' && fits.find((a) => a.id === USD_ACCOUNT.id)) || fits[0];
  if (account || currency !== 'USD') return { data, account };
  return { data: { ...data, accounts: [...data.accounts, USD_ACCOUNT] }, account: USD_ACCOUNT };
}

/** El ingreso que corresponde a un retiro, en su propia moneda. Los dólares se cambian después, a la tasa real. */
export function raybTx(p: RaybPart, accountId: string, today: string): Transaction {
  const date = p.date > today ? today : p.date;
  return {
    id: raybTxId(p),
    type: 'income',
    amount: roundMoney(p.a),
    currency: p.cur,
    categoryId: 'cat_business',
    accountId,
    description: `Ray-B: ${p.t} (${p.k})`,
    date,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

/** Agrega un retiro a la cuenta de su moneda. */
export function addRaybPart(data: FinanceData, p: RaybPart, today: string, apply: Apply): FinanceData {
  if (data.transactions.some((t) => t.id === raybTxId(p))) return data;
  const { data: out, account } = withAccount(data, p.cur);
  if (!account) return data;
  const tx = raybTx(p, account.id, today);
  return { ...out, accounts: apply(out.accounts, tx, 1), transactions: [tx, ...out.transactions] };
}

/** Dólares originales de un retiro que se sumó en soles («$ 500.00 a 3.75»), o 0. */
export function dollarsOf(tx: Transaction): number {
  if (!tx.id.startsWith('rayb_') || tx.currency !== 'PEN') return 0;
  const m = /\$\s*([\d,]+\.\d\d) a [\d.]+$/.exec(tx.notes || '');
  return m ? Number(m[1].replace(/,/g, '')) : 0;
}

/** Pasa ese retiro a dólares: sale de la cuenta en soles y entra en la de dólares. */
export function raybInUsd(data: FinanceData, txId: string, apply: Apply): FinanceData {
  const old = data.transactions.find((t) => t.id === txId);
  const amount = old ? dollarsOf(old) : 0;
  if (!old || !amount) return data;
  const { data: out, account } = withAccount(data, 'USD');
  if (!account) return data;
  const tx: Transaction = { ...old, amount, currency: 'USD', accountId: account.id, notes: undefined };
  return { ...out, accounts: apply(apply(out.accounts, old, -1), tx, 1), transactions: out.transactions.map((t) => (t.id === txId ? tx : t)) };
}

/** Retirado en Ray-B y todavía sin sumar aquí. */
export function raybPending(parts: RaybPart[], data: FinanceData): RaybPart[] {
  const done = new Set(data.transactions.map((t) => t.id));
  const skipped = new Set(data.settings.raybSkip || []);
  return parts.filter((p) => p.st === 'retirado' && p.date >= SINCE && !done.has(raybTxId(p)) && !skipped.has(p.id));
}

/** ¿Hay un ingreso escrito a mano por casi lo mismo y en esos días? Entonces se pregunta. */
function looksNoted(p: RaybPart, data: FinanceData): boolean {
  const day = (d: string) => new Date(`${d}T12:00:00Z`).getTime() / 864e5;
  return data.transactions.some(
    (t) =>
      t.type === 'income' &&
      !t.incomeSourceId &&
      !t.id.startsWith('rayb_') &&
      t.date.slice(0, 10) >= '2026-12-01' &&
      Math.abs(day(t.date.slice(0, 10)) - day(p.date)) <= 7 &&
      Math.abs(convertCurrency(t.amount, t.currency, p.cur, data.settings) - p.a) <= p.a * 0.04
  );
}

/** Suma los retiros nuevos y quita el que se desmarcó en Ray-B. Devuelve los mismos datos si no toca nada. */
export function settleRayb(data: FinanceData, parts: RaybPart[], today: string, apply: Apply): FinanceData {
  let out = data;
  const undone = new Set(parts.filter((p) => p.st !== 'retirado').map(raybTxId));
  const gone = data.transactions.filter((t) => undone.has(t.id) || (t.exchangeOf && undone.has(t.exchangeOf)));
  for (const t of gone)
    out = { ...out, accounts: apply(out.accounts, t, -1), transactions: out.transactions.filter((x) => x.id !== t.id) };
  for (const p of raybPending(parts, data)) {
    if (p.date < AUTO_SINCE || looksNoted(p, data)) continue;
    out = addRaybPart(out, p, today, apply);
  }
  return out;
}
