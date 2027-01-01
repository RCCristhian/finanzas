import { FinanceData, Transaction } from '../types';

/**
 * Lista de espera del registro rápido. Cada gasto o ingreso se anota primero aquí, en el
 * equipo, y después se suma a lo que haya en la nube. Así no se pierde si la app se cierra
 * al instante, ni borra lo que se registró desde otro equipo.
 */
export type QuickOp = { key: string; add: Transaction } | { key: string; del: string };

export function readOps(storageKey: string): QuickOp[] {
  try {
    const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function writeOps(storageKey: string, ops: QuickOp[]): void {
  try {
    if (ops.length) localStorage.setItem(storageKey, JSON.stringify(ops));
    else localStorage.removeItem(storageKey);
  } catch {
    // sin espacio en el equipo
  }
}

/** Se puede aplicar varias veces sin duplicar movimientos ni mover dos veces los saldos. */
export function applyOps(
  data: FinanceData,
  ops: QuickOp[],
  applyToAccounts: (
    accounts: FinanceData['accounts'],
    tx: Transaction,
    factor: 1 | -1
  ) => FinanceData['accounts']
): FinanceData {
  return ops.reduce((acc, op) => {
    if ('add' in op) {
      if (acc.transactions.some((t) => t.id === op.add.id)) return acc;
      return {
        ...acc,
        accounts: applyToAccounts(acc.accounts, op.add, 1),
        transactions: [op.add, ...acc.transactions],
      };
    }
    const found = acc.transactions.find((t) => t.id === op.del);
    if (!found) return acc;
    return {
      ...acc,
      accounts: applyToAccounts(acc.accounts, found, -1),
      transactions: acc.transactions.filter((t) => t.id !== op.del),
    };
  }, data);
}
