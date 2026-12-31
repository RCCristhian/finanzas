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
        month: label.charAt(0).toUpperCase() + label.slice(1).replace('.', ''),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Tendencias anuales, promedios diarios y desglose por medio de pago
        </p>
        <button onClick={() => exportTransactionsCSV(data)} className="rb-btn">
          <Download className="w-4 h-4" /> Exportar Todo a Excel
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Gasto Diario Prom.
          </p>
          <p className="font-num text-xl font-extrabold mt-2" style={{ color: 'var(--bad)' }}>
            {formatMoney(monthStats.avgDaily, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Movimientos Mes
          </p>
          <p className="font-num text-xl font-extrabold mt-2" style={{ color: 'var(--ink)' }}>
            {monthStats.txCount}
          </p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Ahorro Neto (12m)
          </p>
          <p className="font-num text-xl font-extrabold mt-2" style={{ color: 'var(--ok)' }}>
            {formatMoney(
              yearlyTrend.reduce((s, r) => s + r.Ahorro, 0),
              primaryCurrency,
              privacyMode,
              true
            )}
          </p>
        </div>
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Tasa de Ahorro Mes</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {monthStats.totalInc > 0
              ? `${Math.round(((monthStats.totalInc - monthStats.totalExp) / monthStats.totalInc) * 100)}%`
              : '0%'}
          </p>
        </div>
      </div>

      <div className="rb-box p-5">
        <h3 className="text-sm font-bold mb-1" style={{ color: 'var(--ink)' }}>
          Evolución de 12 Meses (Ingresos vs Gastos)
        </h3>
        <p className="text-xs mb-4" style={{ color: 'var(--ink3)' }}>
          Curva histórica anual en {primaryCurrency}
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={yearlyTrend}>
              <defs>
                <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7FD1A8" stopOpacity={0.42} />
                  <stop offset="95%" stopColor="#7FD1A8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E0354F" stopOpacity={0.42} />
                  <stop offset="95%" stopColor="#E0354F" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: '#9c9a94', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fill: '#9c9a94', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                tickFormatter={(v) => (privacyMode ? '•••' : `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#141513',
                  borderColor: 'rgba(255,255,255,0.18)',
                  borderRadius: '14px',
                  color: '#F4F2EE',
                  fontSize: '12px',
                }}
                formatter={(value) => formatMoney(Number(value || 0), primaryCurrency, privacyMode)}
              />
              <Area type="monotone" dataKey="Ingresos" stroke="#7FD1A8" strokeWidth={2.5} fill="url(#incGrad)" />
              <Area type="monotone" dataKey="Gastos" stroke="#E0354F" strokeWidth={2.5} fill="url(#expGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rb-box p-5">
          <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--ink)' }}>
            Mayores Gastos del Mes
          </h3>
          {monthStats.topExpenses.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--ink3)' }}>
              Sin gastos este mes
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {monthStats.topExpenses.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg">{cat?.icon || '💸'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                          {tx.description}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                          {formatFullDate(tx.date)} · {cat?.name || 'Otros'}
                        </p>
                      </div>
                    </div>
                    <span className="font-num text-sm font-bold shrink-0" style={{ color: 'var(--bad)' }}>
                      {formatMoney(tx.amount, tx.currency, privacyMode)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rb-box p-5">
          <h3 className="text-sm font-bold mb-3" style={{ color: 'var(--ink)' }}>
            Gastos por Medio de Pago
          </h3>
          {monthStats.byAccount.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--ink3)' }}>
              Sin gastos este mes
            </p>
          ) : (
            <div className="space-y-3.5">
              {monthStats.byAccount.map((acc) => (
                <div key={acc.id}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                      {acc.icon} {acc.name}
                    </span>
                    <span className="font-num font-bold" style={{ color: 'var(--ink2)' }}>
                      {formatMoney(acc.total, primaryCurrency, privacyMode)} ({acc.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                    <div className="h-full rounded-full" style={{ width: `${acc.pct}%`, background: 'var(--hanko-hi)' }} />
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
