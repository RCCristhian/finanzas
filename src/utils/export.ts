import { FinanceData } from '../types';
import { getTodayISO } from './format';

export function exportTransactionsCSV(data: FinanceData, monthFilter?: string): void {
  const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(data.accounts.map((a) => [a.id, a.name]));

  const rows = data.transactions
    .filter((t) => (!monthFilter ? true : t.date.startsWith(monthFilter)))
    .sort((a, b) => b.date.localeCompare(a.date));

  const header = [
    'Fecha',
    'Tipo',
    'Descripción',
    'Categoría',
    'Cuenta',
    'Cuenta Destino',
    'Monto',
    'Moneda',
    'Notas',
  ];

  const escapeCsv = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    header.join(','),
    ...rows.map((t) =>
      [
        t.date,
        t.type === 'income' ? 'Ingreso' : t.type === 'expense' ? 'Gasto' : 'Transferencia',
        t.description,
        t.type === 'transfer' ? 'Transferencia' : catMap.get(t.categoryId) || 'Sin categoría',
        accMap.get(t.accountId) || '',
        t.toAccountId ? accMap.get(t.toAccountId) || '' : '',
        t.type === 'expense' ? -Math.abs(t.amount) : t.amount,
        t.currency,
        t.notes || '',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const bom = '\uFEFF'; // UTF-8 BOM for Excel Spanish accents
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `control-finanzas-${monthFilter || getTodayISO()}.csv`);
}

export function exportFullBackupJSON(data: FinanceData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, `control-finanzas-respaldo-${getTodayISO()}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
