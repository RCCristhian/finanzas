import { Account, FinanceData } from '../types';
import { DEFAULT_ACCOUNTS } from '../data/defaults';

/** Cuentas de ejemplo que trae la página además de la principal. */
const EXTRAS = DEFAULT_ACCOUNTS.slice(1);

/**
 * Las cuentas que de verdad se usan. Las de ejemplo (Cuenta Sueldo, Yape, Ahorros en dólares)
 * no se muestran mientras sigan en cero y sin nada registrado; los datos no se tocan.
 */
export function accountsInUse(data: FinanceData): Account[] {
  const used = JSON.stringify([data.transactions, data.bills, data.incomeSources, data.debts, data.goals]);
  const list = data.accounts.filter((a) => {
    const sample = EXTRAS.some((e) => e.id === a.id && e.name === a.name);
    return !sample || a.balance !== 0 || used.includes(`"${a.id}"`);
  });
  return list.length ? list : data.accounts.slice(0, 1);
}
