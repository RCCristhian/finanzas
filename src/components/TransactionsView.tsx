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
import { convertCurrency, formatShortDate, formatMoney } from '../utils/format';
import { exportTransactionsCSV } from '../utils/export';
import { leftToExchange } from '../utils/exchange';
import { ExchangeModal } from './ExchangeModal';
import { dollarsOf } from '../utils/raybAuto';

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
  const { data, accounts, deleteTransaction, raybToUsd } = useFinance();
  const [exchange, setExchange] = useState<Transaction | null>(null);
  const { primaryCurrency, privacyMode } = data.settings;

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [scope, setScope] = useState<'month' | 'all'>('month');

  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          {filtered.length} movimientos mostrados
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => onOpenNewTx('expense')} className="rb-btn">
            <Plus className="w-4 h-4" /> Nuevo Movimiento
          </button>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rb-card p-3 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
            Ingresos
          </p>
          <p className="font-num text-sm sm:text-xl font-extrabold mt-1" style={{ color: 'var(--ok)' }}>
            {formatMoney(summary.inc, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rb-card p-3 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
            Gastos
          </p>
          <p className="font-num text-sm sm:text-xl font-extrabold mt-1" style={{ color: 'var(--bad)' }}>
            {formatMoney(summary.exp, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rb-card p-3 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
            Neto
          </p>
          <p
            className="font-num text-sm sm:text-xl font-extrabold mt-1"
            style={{ color: summary.net >= 0 ? 'var(--ink)' : 'var(--bad)' }}
          >
            {formatMoney(summary.net, primaryCurrency, privacyMode)}
          </p>
        </div>
      </div>

      {/* Filters bar */}
      <div className="rb-box p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--ink3)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por concepto, categoría, cuenta o nota..."
              className="rb-input pl-10 py-2 text-sm"
            />
          </div>
          <div
            className="flex gap-1 p-1 rounded-full shrink-0 self-start"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
          >
            <button
              onClick={() => setScope('month')}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors"
              style={
                scope === 'month'
                  ? { background: 'var(--hanko)', color: '#fff' }
                  : { color: 'var(--ink2)' }
              }
            >
              Este mes
            </button>
            <button
              onClick={() => setScope('all')}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors"
              style={
                scope === 'all'
                  ? { background: 'var(--hanko)', color: '#fff' }
                  : { color: 'var(--ink2)' }
              }
            >
              Todo el historial
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="rb-input py-2 text-xs font-medium"
          >
            <option value="all">Todos los tipos</option>
            <option value="expense">Solo Gastos</option>
            <option value="income">Solo Ingresos</option>
            <option value="transfer">Solo Transferencias</option>
          </select>

          {accounts.length > 1 && (
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="rb-input py-2 text-xs font-medium"
            >
              <option value="all">Todas las cuentas</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon} {a.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rb-input py-2 text-xs font-medium"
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
      <div className="rb-box overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center" style={{ color: 'var(--ink3)' }}>
            <Filter className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-semibold">No se encontraron movimientos con esos filtros</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {filtered.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const acc = accMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : null;
              const left = leftToExchange(tx, data);
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 transition-colors hover:bg-white/[0.03]"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-lg shrink-0"
                      style={{
                        background:
                          tx.type === 'income'
                            ? 'var(--ok-bg)'
                            : tx.type === 'expense'
                              ? 'var(--bad-bg)'
                              : 'var(--blue-bg)',
                      }}
                    >
                      {tx.type === 'transfer' ? '🔄' : cat?.icon || '💸'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }}>
                        {tx.description}
                      </p>
                      <div
                        className="flex items-center gap-x-1.5 text-xs mt-0.5 min-w-0"
                        style={{ color: 'var(--ink3)' }}
                      >
                        <span className="shrink-0">{formatShortDate(tx.date)}</span>
                        <span>·</span>
                        <span className="truncate">
                          {tx.type === 'transfer'
                            ? `${acc?.name || ''} → ${toAcc?.name || ''}`
                            : `${cat?.name || 'Sin categoría'} · ${acc?.name || ''}`}
                        </span>
                      </div>
                      {tx.notes && (
                        <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--ink3)' }}>
                          {tx.notes}
                        </p>
                      )}
                      {left > 0 && (
                        <button onClick={() => setExchange(tx)} className="rb-btn-ghost h-9 px-3.5 text-xs mt-2">
                          Cambiar a soles{left < tx.amount ? `: quedan ${formatMoney(left, tx.currency, privacyMode)}` : ''}
                        </button>
                      )}
                      {primaryCurrency === 'PEN' && dollarsOf(tx) > 0 && (
                        <button onClick={() => raybToUsd(tx.id)} className="rb-btn-ghost h-9 px-3.5 text-xs mt-2">
                          Pasar a dólares: {formatMoney(dollarsOf(tx), 'USD', privacyMode)}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right mr-1">
                      <p
                        className="font-num text-sm font-extrabold"
                        style={{
                          color:
                            tx.type === 'income'
                              ? 'var(--ok)'
                              : tx.type === 'expense'
                                ? 'var(--bad)'
                                : 'var(--blue)',
                        }}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatMoney(tx.amount, tx.currency, privacyMode)}
                      </p>
                      {tx.toAmount && toAcc && (
                        <p className="font-num text-[11px]" style={{ color: 'var(--ink3)' }}>
                          → {formatMoney(tx.toAmount, toAcc.currency, privacyMode)}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => onEditTx(tx)}
                      className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-white/10"
                      style={{ color: 'var(--ink3)' }}
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${tx.description}"? Se ajustará el saldo de la cuenta.`)) {
                          deleteTransaction(tx.id);
                        }
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center transition-colors hover:bg-white/10"
                      style={{ color: 'var(--bad)' }}
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="text-center">
        <button
          onClick={() => exportTransactionsCSV(data, scope === 'month' ? selectedMonth : undefined)}
          className="rb-btn-ghost"
        >
          <Download className="w-4 h-4" /> Exportar Excel
        </button>
      </div>
      {exchange && <ExchangeModal tx={exchange} onClose={() => setExchange(null)} />}
    </div>
  );
};
