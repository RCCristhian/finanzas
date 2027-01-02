import { Bill, FinanceData, Transaction } from '../types';
import { addPeriodToDate, convertCurrency, roundMoney } from './format';
import { groupOf } from './recurring';

/** Desde aquí se pagan solas las suscripciones que ya estaban anotadas. Lo vencido antes se paga a mano. */
const SINCE = '2027-01-02';

/** Desde cuándo se paga solo. Las suscripciones, siempre, salvo que se apague; lo demás, solo si se activa. */
const startOf = (b: Bill): string => b.autoFrom ?? (groupOf(b) === 'subs' ? SINCE : '');

export const isAutoBill = (b: Bill): boolean => startOf(b) !== '';

/** ¿Su próxima fecha se paga sola? Lo que ya estaba vencido al activarlo, no. */
export const paysAlone = (b: Bill): boolean => b.status === 'pending' && isAutoBill(b) && b.dueDate >= startOf(b);

/** El pago hecho pasa al historial y la fecha avanza; si era la última cuota o un pago único, termina. */
export function advanceBill(b: Bill, record: Bill['paidHistory'][number]): Bill {
  const paidHistory = [record, ...(b.paidHistory || [])];
  if (b.frequency === 'once') return { ...b, status: 'paid', paidHistory };
  const next = { ...b, status: 'pending' as const, dueDate: addPeriodToDate(b.dueDate, b.frequency), paidHistory };
  if (typeof b.remainingInstallments !== 'number' || b.remainingInstallments <= 0) return next;
  const left = b.remainingInstallments - 1;
  return left <= 0
    ? { ...b, status: 'paid', remainingInstallments: 0, paidHistory }
    : { ...next, remainingInstallments: left };
}

/** Paga lo que ya llegó a su fecha. Devuelve los mismos datos si no toca nada. */
export function settleBills(
  data: FinanceData,
  today: string,
  apply: (accounts: FinanceData['accounts'], tx: Transaction, factor: 1 | -1) => FinanceData['accounts']
): FinanceData {
  let out = data;
  for (const original of data.bills) {
    let bill = original;
    while (paysAlone(bill) && bill.dueDate <= today) {
      const account = out.accounts.find((a) => a.id === bill.accountId) || out.accounts[0];
      if (!account) break;
      const date = bill.dueDate;
      // Mismo código en todos los equipos: dos que abran a la vez no lo descuentan doble
      const tx: Transaction = {
        id: `auto_${bill.id}_${date}`,
        type: 'expense',
        amount: roundMoney(convertCurrency(bill.amount, bill.currency, account.currency, out.settings)),
        currency: account.currency,
        categoryId: bill.categoryId,
        accountId: account.id,
        description: `Pago: ${bill.name}`,
        date,
        billId: bill.id,
        notes: bill.notes,
        createdAt: `${date}T12:00:00.000Z`,
      };
      bill = advanceBill(bill, { date, amount: roundMoney(bill.amount), transactionId: tx.id });
      const paid = bill;
      const repeated = out.transactions.some((t) => t.id === tx.id);
      out = {
        ...out,
        accounts: repeated ? out.accounts : apply(out.accounts, tx, 1),
        transactions: repeated ? out.transactions : [tx, ...out.transactions],
        bills: out.bills.map((b) => (b.id === paid.id ? paid : b)),
      };
    }
  }
  return out;
}
