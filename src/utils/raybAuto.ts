import type { RaybPart } from '../services/rayb';
import { Account, FinanceData, Transaction } from '../types';
import { convertCurrency, formatMoney, roundMoney } from './format';

/** Desde aquí los retiros se suman solos. Los del día anterior se ofrecen con botones. */
const AUTO_SINCE = '2027-01-02';
const SINCE = '2027-01-01';

type Apply = (accounts: FinanceData['accounts'], tx: Transaction, factor: 1 | -1) => FinanceData['accounts'];

/** Mismo código en todos los equipos: un retiro nunca se suma dos veces. */
export const raybTxId = (p: RaybPart): string => `rayb_${p.id}`;

const accountFor = (data: FinanceData): Account | undefined =>
  data.accounts.find((a) => a.currency === data.settings.primaryCurrency && a.type !== 'credit_card') || data.accounts[0];

/** El ingreso que corresponde a un retiro, con el tipo de cambio que tiene ese pago en Ray-B. */
export function raybTx(p: RaybPart, data: FinanceData, today: string): Transaction | undefined {
  const account = accountFor(data);
  if (!account) return undefined;
  const amount = p.cur === account.currency ? p.a : convertCurrency(p.cur === 'USD' ? p.a * p.tc : p.a, 'PEN', account.currency, data.settings);
  const date = p.date > today ? today : p.date;
  return {
    id: raybTxId(p),
    type: 'income',
    amount: roundMoney(amount),
    currency: account.currency,
    categoryId: 'cat_business',
    accountId: account.id,
    description: `Ray-B: ${p.t} (${p.k})`,
    date,
    notes: p.cur === 'USD' && account.currency !== 'USD' ? `${formatMoney(p.a, 'USD')} a ${p.tc}` : undefined,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

/** Retirado en Ray-B y todavía sin sumar aquí. */
export function raybPending(parts: RaybPart[], data: FinanceData): RaybPart[] {
  const done = new Set(data.transactions.map((t) => t.id));
  const skipped = new Set(data.settings.raybSkip || []);
  return parts.filter((p) => p.st === 'retirado' && p.date >= SINCE && !done.has(raybTxId(p)) && !skipped.has(p.id));
}

/** ¿Hay un ingreso escrito a mano por casi lo mismo y en esos días? Entonces se pregunta. */
function looksNoted(tx: Transaction, data: FinanceData): boolean {
  const day = (d: string) => new Date(`${d}T12:00:00Z`).getTime() / 864e5;
  return data.transactions.some(
    (t) =>
      t.type === 'income' &&
      !t.incomeSourceId &&
      !t.id.startsWith('rayb_') &&
      t.date.slice(0, 10) >= '2026-12-01' &&
      Math.abs(day(t.date.slice(0, 10)) - day(tx.date)) <= 7 &&
      Math.abs(convertCurrency(t.amount, t.currency, tx.currency, data.settings) - tx.amount) <= tx.amount * 0.03
  );
}

/** Suma los retiros nuevos y quita el que se desmarcó en Ray-B. Devuelve los mismos datos si no toca nada. */
export function settleRayb(data: FinanceData, parts: RaybPart[], today: string, apply: Apply): FinanceData {
  let out = data;
  const undone = new Set(parts.filter((p) => p.st !== 'retirado').map(raybTxId));
  for (const t of data.transactions.filter((x) => undone.has(x.id)))
    out = { ...out, accounts: apply(out.accounts, t, -1), transactions: out.transactions.filter((x) => x.id !== t.id) };
  for (const p of raybPending(parts, data)) {
    const tx = raybTx(p, out, today);
    if (!tx || p.date < AUTO_SINCE || looksNoted(tx, data)) continue;
    out = { ...out, accounts: apply(out.accounts, tx, 1), transactions: [tx, ...out.transactions] };
  }
  return out;
}
