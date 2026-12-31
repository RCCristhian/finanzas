import React, { useState, useMemo } from 'react';
import {
  Search,
  Download,
  Plus,
  Pencil,
  Trash2,
  Filter,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Transaction, TransactionType } from '../types';
import { convertCurrency, formatFullDate, formatMoney } from '../utils/format';
import { exportTransactionsCSV } from '../utils/export';

interface TransactionsViewProps {
  selectedMonth: string;
  onEditTx: (tx: Transaction) => void;
  onOpenNewTx: (type?: TransactionType) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  selectedMonth,
  onEditTx,
  onOpenNewTx,
}) => {
  const { data, deleteTransaction } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scope, setScope] = useState<'month' | 'all'>('month');

  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accMap = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.transactions
      .filter((t) => {
        if (scope === 'month' && !t.date.startsWith(selectedMonth)) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (accountFilter !== 'all' && t.accountId !== accountFilter && t.toAccountId !== accountFilter)
          return false;
        if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
        if (q) {
          const catName = catMap.get(t.categoryId)?.name.toLowerCase() || '';
          const accName = accMap.get(t.accountId)?.name.toLowerCase() || '';
          return (
            t.description.toLowerCase().includes(q) ||
            (t.notes || '').toLowerCase().includes(q) ||
            catName.includes(q) ||
            accName.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [data.transactions, scope, selectedMonth, typeFilter, accountFilter, categoryFilter, query, catMap, accMap]);

  const summary = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const t of filtered) {
      const val = convertCurrency(t.amount, t.currency, primaryCurrency, data.settings);
      if (t.type === 'income') inc += val;
      if (t.type === 'expense') exp += val;
    }
    return { inc, exp, net: inc - exp };
  }, [filtered, primaryCurrency, data.settings]);

  return (
    <div className="space-y-4">
      {/* Header actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Movimientos</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Historial completo de gastos, ingresos y transferencias
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => exportTransactionsCSV(data, scope === 'month' ? selectedMonth : undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" /> Exportar Excel (CSV)
          </button>
          <button
            onClick={() => onOpenNewTx('expense')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" /> Nuevo Movimiento
          </button>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-slate-400">Ingresos</p>
          <p className="text-sm sm:text-lg font-bold font-mono-num text-emerald-500 mt-0.5">
            {formatMoney(summary.inc, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-slate-400">Gastos</p>
          <p className="text-sm sm:text-lg font-bold font-mono-num text-rose-500 mt-0.5">
            {formatMoney(summary.exp, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-slate-400">Neto</p>
          <p
            className={`text-sm sm:text-lg font-bold font-mono-num mt-0.5 ${
              summary.net >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-500'
            }`}
          >
            {formatMoney(summary.net, primaryCurrency, privacyMode)}
          </p>
        </div>
      </div>

      {/* Filters bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por descripción, categoría, cuenta o nota..."
              className="w-full pl-10 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
            <button
              onClick={() => setScope('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                scope === 'month'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Este mes
            </button>
            <button
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                scope === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Todo el historial
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <option value="all">Todos los tipos</option>
            <option value="expense">Solo Gastos</option>
            <option value="income">Solo Ingresos</option>
            <option value="transfer">Solo Transferencias</option>
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <option value="all">Todas las cuentas</option>
            {data.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.icon} {a.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <option value="all">Todas las categorías</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Transactions List */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-slate-400">
            <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium">No se encontraron movimientos con esos filtros</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const acc = accMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : null;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                        tx.type === 'income'
                          ? 'bg-emerald-500/15'
                          : tx.type === 'expense'
                            ? 'bg-rose-500/10'
                            : 'bg-sky-500/15'
                      }`}
                    >
                      {tx.type === 'transfer' ? '🔄' : cat?.icon || '💸'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {tx.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{formatFullDate(tx.date)}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          {tx.type === 'income' && <ArrowDownLeft className="w-3 h-3 text-emerald-500" />}
                          {tx.type === 'expense' && <ArrowUpRight className="w-3 h-3 text-rose-500" />}
                          {tx.type === 'transfer' && <ArrowLeftRight className="w-3 h-3 text-sky-500" />}
                          {tx.type === 'transfer'
                            ? `${acc?.name || ''} → ${toAcc?.name || ''}`
                            : `${cat?.name || 'Sin categoría'} · ${acc?.name || ''}`}
                        </span>
                      </div>
                      {tx.notes && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{tx.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p
                        className={`text-sm font-bold font-mono-num ${
                          tx.type === 'income'
                            ? 'text-emerald-500'
                            : tx.type === 'expense'
                              ? 'text-rose-500'
                              : 'text-sky-500'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatMoney(tx.amount, tx.currency, privacyMode)}
                      </p>
                      {tx.toAmount && toAcc && (
                        <p className="text-[11px] font-mono-num text-slate-400">
                          → {formatMoney(tx.toAmount, toAcc.currency, privacyMode)}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => onEditTx(tx)}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${tx.description}"? Se ajustará el saldo de la cuenta.`)) {
                          deleteTransaction(tx.id);
                        }
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
