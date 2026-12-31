import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useFinance } from '../context/FinanceContext';
import { convertCurrency, formatFullDate, formatMoney, shiftMonth } from '../utils/format';
import { exportTransactionsCSV } from '../utils/export';

interface ReportsViewProps {
  selectedMonth: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ selectedMonth }) => {
  const { data } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const toPrimary = (amt: number, cur = primaryCurrency) =>
    convertCurrency(amt, cur, primaryCurrency, data.settings);

  // 12-month history
  const yearlyTrend = useMemo(() => {
    const arr = [];
    for (let i = 11; i >= 0; i--) {
      const m = shiftMonth(selectedMonth, -i);
      let ing = 0;
      let gas = 0;
      for (const tx of data.transactions) {
        if (!tx.date.startsWith(m)) continue;
        const val = toPrimary(tx.amount, tx.currency);
        if (tx.type === 'income') ing += val;
        if (tx.type === 'expense') gas += val;
      }
      const [y, mm] = m.split('-').map(Number);
      const label = new Date(y, mm - 1, 1).toLocaleDateString('es-PE', { month: 'short' });
      arr.push({
        month: `${label.charAt(0).toUpperCase() + label.slice(1)}`,
        Ingresos: Math.round(ing * 100) / 100,
        Gastos: Math.round(gas * 100) / 100,
        Ahorro: Math.round((ing - gas) * 100) / 100,
      });
    }
    return arr;
  }, [data.transactions, selectedMonth, data.settings]);

  const monthStats = useMemo(() => {
    const txs = data.transactions.filter((t) => t.date.startsWith(selectedMonth));
    const expenses = txs.filter((t) => t.type === 'expense');
    const totalExp = expenses.reduce((s, t) => s + toPrimary(t.amount, t.currency), 0);
    const totalInc = txs
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + toPrimary(t.amount, t.currency), 0);

    const [y, m] = selectedMonth.split('-').map(Number);
    const now = new Date();
    const daysElapsed =
      now.getFullYear() === y && now.getMonth() + 1 === m
        ? Math.max(1, now.getDate())
        : new Date(y, m, 0).getDate();

    const avgDaily = totalExp / daysElapsed;

    const topExpenses = [...expenses]
      .sort((a, b) => toPrimary(b.amount, b.currency) - toPrimary(a.amount, a.currency))
      .slice(0, 8);

    // By account
    const accTotals: Record<string, number> = {};
    for (const e of expenses) {
      accTotals[e.accountId] = (accTotals[e.accountId] || 0) + toPrimary(e.amount, e.currency);
    }
    const byAccount = Object.entries(accTotals)
      .map(([accId, total]) => {
        const acc = data.accounts.find((a) => a.id === accId);
        return {
          id: accId,
          name: acc?.name || 'Cuenta',
          icon: acc?.icon || '🏦',
          total,
          pct: totalExp > 0 ? Math.round((total / totalExp) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    return { totalExp, totalInc, avgDaily, topExpenses, byAccount, txCount: txs.length };
  }, [data.transactions, data.accounts, selectedMonth, data.settings]);

  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Reportes y Análisis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tendencias anuales, promedios diarios y mayores gastos del mes
          </p>
        </div>
        <button
          onClick={() => exportTransactionsCSV(data)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Download className="w-4 h-4" /> Exportar Todo a Excel (CSV)
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Gasto Promedio Diario</p>
          <p className="text-xl font-extrabold font-mono-num text-rose-500 mt-1">
            {formatMoney(monthStats.avgDaily, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Movimientos del Mes</p>
          <p className="text-xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {monthStats.txCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Ahorro Neto (12m)</p>
          <p className="text-xl font-extrabold font-mono-num text-emerald-500 mt-1">
            {formatMoney(
              yearlyTrend.reduce((s, r) => s + r.Ahorro, 0),
              primaryCurrency,
              privacyMode,
              true
            )}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Tasa de Ahorro Mes</p>
          <p className="text-xl font-extrabold font-mono-num text-sky-500 mt-1">
            {monthStats.totalInc > 0
              ? `${Math.round(((monthStats.totalInc - monthStats.totalExp) / monthStats.totalInc) * 100)}%`
              : '0%'}
          </p>
        </div>
      </div>

      {/* 12 Month Trend Area Chart */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <h3 className="font-bold text-slate-900 dark:text-white mb-1">
          Evolución de 12 Meses (Ingresos vs Gastos)
        </h3>
        <p className="text-xs text-slate-500 mb-4">Vista histórica anual en {primaryCurrency}</p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={yearlyTrend}>
              <defs>
                <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={54}
                tickFormatter={(v) => (privacyMode ? '•••' : `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#1e293b',
                  borderRadius: '12px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                formatter={(value) => formatMoney(Number(value || 0), primaryCurrency, privacyMode)}
              />
              <Area type="monotone" dataKey="Ingresos" stroke="#10b981" strokeWidth={2.5} fill="url(#incGrad)" />
              <Area type="monotone" dataKey="Gastos" stroke="#f43f5e" strokeWidth={2.5} fill="url(#expGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Expenses + Spending by Account */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 dark:text-white mb-3">
            Mayores Gastos del Mes
          </h3>
          {monthStats.topExpenses.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Sin gastos este mes</p>
          ) : (
            <div className="space-y-2.5">
              {monthStats.topExpenses.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg">{cat?.icon || '💸'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatFullDate(tx.date)} · {cat?.name || 'Otros'}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold font-mono-num text-rose-500 shrink-0">
                      {formatMoney(tx.amount, tx.currency, privacyMode)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 dark:text-white mb-3">
            Gastos por Medio de Pago / Cuenta
          </h3>
          {monthStats.byAccount.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Sin gastos este mes</p>
          ) : (
            <div className="space-y-3.5">
              {monthStats.byAccount.map((acc) => (
                <div key={acc.id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {acc.icon} {acc.name}
                    </span>
                    <span className="font-mono-num font-bold">
                      {formatMoney(acc.total, primaryCurrency, privacyMode)} ({acc.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${acc.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
