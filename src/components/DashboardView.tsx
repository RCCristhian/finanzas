import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarClock,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { NavTab, TransactionType } from '../types';
import {
  convertCurrency,
  daysUntil,
  formatMoney,
  formatShortDate,
  shiftMonth,
} from '../utils/format';

interface DashboardViewProps {
  selectedMonth: string;
  onSelectMonth: (m: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenNewTx: (type?: TransactionType) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedMonth,
  onSelectMonth,
  onNavigate,
  onOpenNewTx,
}) => {
  const { data, payBill } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;
  const [chartMode, setChartMode] = useState<'flow' | 'expense'>('flow');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const toPrimary = (amount: number, cur = primaryCurrency) =>
    convertCurrency(amount, cur, primaryCurrency, data.settings);

  // Net Worth & Liquid Assets
  const { netWorth, totalAssets, totalCardDebt, totalOtherDebts } = useMemo(() => {
    let assets = 0;
    let cardDebt = 0;
    for (const acc of data.accounts) {
      if (!acc.includeInNetWorth) continue;
      const val = toPrimary(acc.balance, acc.currency);
      if (acc.type === 'credit_card') cardDebt += val;
      else assets += val;
    }
    const otherDebts = data.debts
      .filter((d) => d.direction === 'i_owe')
      .reduce((sum, d) => sum + toPrimary(Math.max(0, d.totalAmount - d.paidAmount), d.currency), 0);

    return {
      totalAssets: assets,
      totalCardDebt: cardDebt,
      totalOtherDebts: otherDebts,
      netWorth: assets - cardDebt - otherDebts,
    };
  }, [data.accounts, data.debts, data.settings]);

  // Month breakdown
  const { monthIncome, monthExpense, prevMonthExpense, categoryBreakdown } = useMemo(() => {
    const prevMonth = shiftMonth(selectedMonth, -1);
    let inc = 0;
    let exp = 0;
    let prevExp = 0;
    const catTotals: Record<string, number> = {};

    for (const tx of data.transactions) {
      const val = toPrimary(tx.amount, tx.currency);
      if (tx.date.startsWith(selectedMonth)) {
        if (tx.type === 'income') inc += val;
        if (tx.type === 'expense') {
          exp += val;
          catTotals[tx.categoryId] = (catTotals[tx.categoryId] || 0) + val;
        }
      } else if (tx.date.startsWith(prevMonth) && tx.type === 'expense') {
        prevExp += val;
      }
    }

    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    // Curated architectural palette for donut slices
    const palette = ['#E0354F', '#7FD1A8', '#F0B866', '#9DB8F0', '#C49BDF', '#E58A54', '#72C2C2'];
    const breakdown = Object.entries(catTotals)
      .map(([catId, total], idx) => {
        const cat = catMap.get(catId);
        return {
          id: catId,
          name: cat?.name || 'Otros',
          icon: cat?.icon || '📦',
          color: palette[idx % palette.length],
          value: Math.round(total * 100) / 100,
        };
      })
      .sort((a, b) => b.value - a.value);

    return {
      monthIncome: inc,
      monthExpense: exp,
      prevMonthExpense: prevExp,
      categoryBreakdown: breakdown,
    };
  }, [data.transactions, data.categories, selectedMonth, data.settings]);

  // Pending bills
  const upcomingBills = useMemo(() => {
    return data.bills
      .filter((b) => b.status === 'pending')
      .map((b) => ({ ...b, days: daysUntil(b.dueDate) }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [data.bills]);

  const pendingBillsThisMonth = useMemo(() => {
    return upcomingBills
      .filter((b) => b.dueDate.startsWith(selectedMonth) || b.days < 0)
      .reduce((sum, b) => sum + toPrimary(b.amount, b.currency), 0);
  }, [upcomingBills, selectedMonth, data.settings]);

  const monthBalance = monthIncome - monthExpense;
  const realDisposable = monthBalance - pendingBillsThisMonth;
  const savingsRate = monthIncome > 0 ? Math.round((monthBalance / monthIncome) * 100) : 0;

  // Last 8 months for Ray-B glowing vertical glass bars
  const barSeries = useMemo(() => {
    const arr = [];
    for (let i = 7; i >= 0; i--) {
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
      const short = new Date(y, mm - 1, 1).toLocaleDateString('es-PE', { month: 'short' });
      arr.push({
        key: m,
        label: short.charAt(0).toUpperCase() + short.slice(1).replace('.', ''),
        income: Math.round(ing * 100) / 100,
        expense: Math.round(gas * 100) / 100,
        net: Math.round((ing - gas) * 100) / 100,
        isCurrent: m === selectedMonth,
      });
    }
    const maxVal = Math.max(
      1,
      ...arr.map((a) => (chartMode === 'flow' ? Math.max(a.income, a.expense) : a.expense))
    );
    return { items: arr, maxVal };
  }, [data.transactions, selectedMonth, data.settings, chartMode]);

  // CSS Conic Gradient for crisp Ray-B Glass Donut
  const donutGradient = useMemo(() => {
    if (categoryBreakdown.length === 0 || monthExpense <= 0) {
      return 'conic-gradient(var(--line) 0deg 360deg)';
    }
    let accDeg = 0;
    const stops = categoryBreakdown.map((c) => {
      const deg = (c.value / monthExpense) * 360;
      const start = accDeg;
      accDeg += deg;
      return `${c.color} ${start.toFixed(1)}deg ${accDeg.toFixed(1)}deg`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [categoryBreakdown, monthExpense]);

  // Budgets
  const budgetStatuses = useMemo(() => {
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    return data.budgets
      .map((b) => {
        const spent = data.transactions
          .filter(
            (t) =>
              t.type === 'expense' &&
              t.categoryId === b.categoryId &&
              t.date.startsWith(selectedMonth)
          )
          .reduce((s, t) => s + toPrimary(t.amount, t.currency), 0);
        const limit = toPrimary(b.limit, b.currency);
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        const cat = catMap.get(b.categoryId);
        return {
          id: b.id,
          name: cat?.name || 'Categoría',
          icon: cat?.icon || '📌',
          spent,
          limit,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [data.budgets, data.transactions, data.categories, selectedMonth, data.settings]);

  const recentTxs = useMemo(() => {
    return [...data.transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  }, [data.transactions]);

  const expDeltaPct =
    prevMonthExpense > 0
      ? Math.round(((monthExpense - prevMonthExpense) / prevMonthExpense) * 100)
      : null;

  const activeBarItem =
    barSeries.items.find((i) => i.key === hoveredMonth) ||
    barSeries.items[barSeries.items.length - 1];

  return (
    <div className="space-y-4">
      {/* ROW 1: Ray-B Asymmetric Bento (2x2 KPI Cards + Glowing Glass Bar Chart) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: 2x2 KPI Bento */}
        <div className="xl:col-span-5 grid grid-cols-2 gap-3.5">
          {/* HERO KPI: Patrimonio Neto (Signature Hanko Crimson Card) */}
          <button
            onClick={() => onNavigate('accounts')}
            className="rb-card-hi text-left flex flex-col justify-between min-h-[146px] group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/85">Patrimonio Neto</span>
              <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center transition-transform group-hover:scale-105">
                <Wallet className="w-4 h-4 text-white" />
              </span>
            </div>
            <div className="mt-3">
              <p className="font-num text-xl sm:text-[26px] font-extrabold leading-tight text-white">
                {formatMoney(netWorth, primaryCurrency, privacyMode)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-white/80">
                <span>Activos {formatMoney(totalAssets, primaryCurrency, privacyMode, true)}</span>
                {totalCardDebt + totalOtherDebts > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 font-bold text-white">
                    -{formatMoney(totalCardDebt + totalOtherDebts, primaryCurrency, privacyMode, true)}
                  </span>
                )}
              </div>
            </div>
          </button>

          {/* KPI 2: Ingresos */}
          <button
            onClick={() => onOpenNewTx('income')}
            className="rb-card text-left flex flex-col justify-between min-h-[146px] group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
                Ingresos del Mes
              </span>
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
              >
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="font-num text-xl sm:text-[25px] font-extrabold leading-tight" style={{ color: 'var(--ok)' }}>
                {formatMoney(monthIncome, primaryCurrency, privacyMode)}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px]" style={{ color: 'var(--ink3)' }}>
                <span>Sueldos y extras</span>
                <span className="font-bold group-hover:underline" style={{ color: 'var(--ok)' }}>
                  + Agregar
                </span>
              </div>
            </div>
          </button>

          {/* KPI 3: Gastos */}
          <button
            onClick={() => onOpenNewTx('expense')}
            className="rb-card text-left flex flex-col justify-between min-h-[146px] group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
                Gastos del Mes
              </span>
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--bad-bg)', color: 'var(--bad)' }}
              >
                <TrendingDown className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="font-num text-xl sm:text-[25px] font-extrabold leading-tight" style={{ color: 'var(--ink)' }}>
                {formatMoney(monthExpense, primaryCurrency, privacyMode)}
              </p>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px]">
                {expDeltaPct !== null ? (
                  <span className={`rb-tag ${expDeltaPct > 0 ? 'rb-tag-bad' : 'rb-tag-ok'}`}>
                    {expDeltaPct > 0 ? '+' : ''}
                    {expDeltaPct}% vs ant.
                  </span>
                ) : (
                  <span style={{ color: 'var(--ink3)' }}>Mes actual</span>
                )}
                <span className="font-bold group-hover:underline" style={{ color: 'var(--bad)' }}>
                  + Gasto
                </span>
              </div>
            </div>
          </button>

          {/* KPI 4: Balance Libre Real */}
          <button
            onClick={() => onNavigate('bills')}
            className="rb-card text-left flex flex-col justify-between min-h-[146px] group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
                Libre Real
              </span>
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}
              >
                <CalendarClock className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <p
                className="font-num text-xl sm:text-[25px] font-extrabold leading-tight"
                style={{ color: realDisposable >= 0 ? 'var(--ink)' : 'var(--bad)' }}
              >
                {formatMoney(realDisposable, primaryCurrency, privacyMode)}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px]" style={{ color: 'var(--ink3)' }}>
                <span>Por pagar: {formatMoney(pendingBillsThisMonth, primaryCurrency, privacyMode, true)}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          </button>
        </div>

        {/* Right: Signature Ray-B Glowing Glass Bar Chart */}
        <div className="xl:col-span-7 rb-box p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
            <div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                  Flujo de Caja Mensual
                </h3>
                <span className="text-xs" style={{ color: 'var(--ink3)' }}>
                  Toca cualquier mes para inspeccionar
                </span>
              </div>
              {activeBarItem && (
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs font-num">
                  <span style={{ color: 'var(--ok)' }}>
                    ● Ingresos: <strong>{formatMoney(activeBarItem.income, primaryCurrency, privacyMode)}</strong>
                  </span>
                  <span style={{ color: 'var(--bad)' }}>
                    ● Gastos: <strong>{formatMoney(activeBarItem.expense, primaryCurrency, privacyMode)}</strong>
                  </span>
                  <span style={{ color: 'var(--ink2)' }}>
                    Neto: <strong>{formatMoney(activeBarItem.net, primaryCurrency, privacyMode)}</strong>
                  </span>
                </div>
              )}
            </div>

            <div
              className="flex items-center gap-1 p-1 rounded-full text-[11px] font-bold"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
            >
              <button
                onClick={() => setChartMode('flow')}
                className="px-3 py-1 rounded-full transition-colors"
                style={
                  chartMode === 'flow'
                    ? { background: 'var(--hanko)', color: '#fff' }
                    : { color: 'var(--ink2)' }
                }
              >
                Ingresos vs Gastos
              </button>
              <button
                onClick={() => setChartMode('expense')}
                className="px-3 py-1 rounded-full transition-colors"
                style={
                  chartMode === 'expense'
                    ? { background: 'var(--hanko)', color: '#fff' }
                    : { color: 'var(--ink2)' }
                }
              >
                Solo Gastos
              </button>
            </div>
          </div>

          {/* Glowing vertical bars */}
          <div className="grid grid-cols-8 gap-2 sm:gap-3 items-end h-[210px] pt-8">
            {barSeries.items.map((item) => {
              const incH = Math.max(4, Math.round((item.income / barSeries.maxVal) * 100));
              const expH = Math.max(4, Math.round((item.expense / barSeries.maxVal) * 100));
              const isCur = item.isCurrent;
              return (
                <button
                  key={item.key}
                  onClick={() => onSelectMonth(item.key)}
                  onMouseEnter={() => setHoveredMonth(item.key)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className="h-full flex flex-col justify-end items-center group relative cursor-pointer"
                >
                  {/* Floating value pill for current or hovered */}
                  <span
                    className={`absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-lg text-[10px] font-bold font-num whitespace-nowrap pointer-events-none transition-opacity ${
                      isCur ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    style={{ background: '#F4F2EE', color: '#1C1D1A' }}
                  >
                    {formatMoney(
                      chartMode === 'flow' ? item.net : item.expense,
                      primaryCurrency,
                      privacyMode,
                      true
                    )}
                  </span>

                  <div className="w-full h-full flex items-end justify-center gap-1">
                    {chartMode === 'flow' && (
                      <i
                        className="rb-bar-col rb-bar-col-ok flex-1"
                        style={{ height: `${incH}%` }}
                      />
                    )}
                    <i
                      className="rb-bar-col flex-1"
                      data-cur={isCur ? 'true' : 'false'}
                      style={{ height: `${expH}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-8 gap-2 sm:gap-3 mt-2.5 text-center">
            {barSeries.items.map((item) => (
              <span
                key={item.key}
                className="text-[11px] font-semibold"
                style={{ color: item.isCurrent ? 'var(--ink)' : 'var(--ink3)' }}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ROW 2: Ray-B 3-Column Section (Big Stat + Glass Donut + Upcoming Bills) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Col 1: Huge Architectural Savings Rate */}
        <div className="lg:col-span-3 rb-box p-5 flex flex-col justify-between min-h-[225px]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Tasa de Ahorro
            </span>
            <span className={`rb-tag ${savingsRate >= 20 ? 'rb-tag-ok' : savingsRate > 0 ? 'rb-tag-warn' : 'rb-tag-bad'}`}>
              {savingsRate >= 20 ? 'Óptimo' : savingsRate > 0 ? 'Moderado' : 'Déficit'}
            </span>
          </div>

          <div className="my-2">
            <p className="font-num text-[50px] font-extrabold leading-none tracking-tight" style={{ color: 'var(--ink)' }}>
              {savingsRate}
              <span className="text-2xl font-bold" style={{ color: 'var(--hanko-hi)' }}>%</span>
            </p>
            <p className="font-serif-ed italic text-sm mt-2" style={{ color: 'var(--ink2)' }}>
              {monthBalance >= 0
                ? `Excedente mensual de ${formatMoney(monthBalance, primaryCurrency, privacyMode)}`
                : `Déficit de ${formatMoney(Math.abs(monthBalance), primaryCurrency, privacyMode)}`}
            </p>
          </div>

          <div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, Math.max(0, savingsRate))}%`,
                  background: savingsRate >= 20 ? 'var(--ok)' : 'var(--hanko-hi)',
                }}
              />
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: 'var(--ink3)' }}>
              Meta saludable recomendada: ≥ 20%
            </p>
          </div>
        </div>

        {/* Col 2: Ray-B Glass Conic Donut (Gastos por Categoría) */}
        <div className="lg:col-span-4 rb-box p-5 flex flex-col justify-between min-h-[225px]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Distribución de Gastos
            </h3>
            <span className="text-xs font-num" style={{ color: 'var(--ink3)' }}>
              {categoryBreakdown.length} categorías
            </span>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                Sin gastos este mes
              </p>
              <button onClick={() => onOpenNewTx('expense')} className="rb-btn-ghost mt-3 h-8 text-xs">
                + Registrar gasto
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-5 flex-wrap sm:flex-nowrap">
              <div
                className="w-[126px] h-[126px] rounded-full relative flex-none shadow-lg"
                style={{ background: donutGradient }}
              >
                <div
                  className="absolute inset-[24px] rounded-full flex flex-col items-center justify-center text-center px-1"
                  style={{ background: 'var(--donut-hole)', backdropFilter: 'blur(6px)' }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
                    Total
                  </span>
                  <span className="font-num text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                    {formatMoney(monthExpense, primaryCurrency, privacyMode, true)}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-[140px] space-y-2 max-h-[150px] overflow-y-auto rb-scroll pr-1">
                {categoryBreakdown.slice(0, 6).map((item) => {
                  const pct = monthExpense > 0 ? Math.round((item.value / monthExpense) * 100) : 0;
                  return (
                    <div key={item.id} className="flex items-center gap-2 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-none"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate flex-1" style={{ color: 'var(--ink2)' }}>
                        {item.icon} {item.name}
                      </span>
                      <span className="font-num font-bold shrink-0" style={{ color: 'var(--ink)' }}>
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Col 3: Upcoming Bills Quick Action */}
        <div className="lg:col-span-5 rb-box p-5 flex flex-col justify-between min-h-[225px]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Próximos Pagos Pendientes
              </h3>
              {upcomingBills.length > 0 && (
                <span className="rb-tag rb-tag-warn">{upcomingBills.length}</span>
              )}
            </div>
            <button
              onClick={() => onNavigate('bills')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--ink2)' }}
            >
              Ver todos →
            </button>
          </div>

          {upcomingBills.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <Sparkles className="w-6 h-6 mb-1.5" style={{ color: 'var(--ok)' }} />
              <p className="text-xs" style={{ color: 'var(--ink2)' }}>
                ¡Estás al día! Sin pagos pendientes.
              </p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {upcomingBills.slice(0, 3).map((bill) => {
                const cat = data.categories.find((c) => c.id === bill.categoryId);
                const isOverdue = bill.days < 0;
                const isSoon = bill.days >= 0 && bill.days <= 3;
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--ink)' }}>
                        {cat?.icon || '🧾'} {bill.name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`rb-tag ${
                            isOverdue ? 'rb-tag-bad' : isSoon ? 'rb-tag-warn' : 'rb-tag-blue'
                          }`}
                          style={{ padding: '1px 8px', fontSize: '10.5px' }}
                        >
                          {isOverdue
                            ? `Atrasado ${Math.abs(bill.days)}d`
                            : bill.days === 0
                              ? 'Vence HOY'
                              : `${formatShortDate(bill.dueDate)} · ${bill.days}d`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-num text-sm font-bold" style={{ color: 'var(--ink)' }}>
                        {formatMoney(bill.amount, bill.currency, privacyMode)}
                      </span>
                      <button
                        onClick={() =>
                          payBill(
                            bill.id,
                            bill.amount,
                            bill.accountId || data.accounts[0]?.id || ''
                          )
                        }
                        className="rb-btn h-8 px-3 text-[11px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Pagar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ROW 3: Accounts + Budgets + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Accounts */}
        <div className="lg:col-span-4 rb-box p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Cuentas y Tarjetas
            </h3>
            <button
              onClick={() => onNavigate('accounts')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--ink2)' }}
            >
              Gestionar →
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {data.accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                style={{ borderColor: 'var(--line)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0"
                    style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
                  >
                    {acc.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--ink)' }}>
                      {acc.name}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                      {acc.type === 'credit_card' ? 'Deuda tarjeta' : acc.currency}
                    </p>
                  </div>
                </div>
                <span
                  className="font-num text-sm font-bold shrink-0"
                  style={{
                    color: acc.type === 'credit_card' && acc.balance > 0 ? 'var(--bad)' : 'var(--ink)',
                  }}
                >
                  {acc.type === 'credit_card' && acc.balance > 0 ? '-' : ''}
                  {formatMoney(acc.balance, acc.currency, privacyMode)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Budgets */}
        <div className="lg:col-span-4 rb-box p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Presupuestos del Mes
            </h3>
            <button
              onClick={() => onNavigate('budgets')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--ink2)' }}
            >
              Configurar →
            </button>
          </div>
          {budgetStatuses.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--ink3)' }}>
              Sin límites configurados todavía
            </div>
          ) : (
            <div className="space-y-3.5">
              {budgetStatuses.slice(0, 5).map((b) => {
                const over = b.pct > 100;
                const warn = b.pct >= 80 && !over;
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold truncate" style={{ color: 'var(--ink)' }}>
                        {b.icon} {b.name}
                      </span>
                      <span
                        className="font-num font-bold flex items-center gap-1"
                        style={{ color: over ? 'var(--bad)' : warn ? 'var(--warn)' : 'var(--ok)' }}
                      >
                        {over && <AlertTriangle className="w-3.5 h-3.5" />}
                        {b.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, b.pct)}%`,
                          background: over
                            ? 'var(--hanko-hi)'
                            : warn
                              ? 'var(--warn)'
                              : 'var(--ok)',
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-num mt-1" style={{ color: 'var(--ink3)' }}>
                      <span>{formatMoney(b.spent, primaryCurrency, privacyMode)}</span>
                      <span>de {formatMoney(b.limit, primaryCurrency, privacyMode)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-4 rb-box p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Actividad Reciente
            </h3>
            <button
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--ink2)' }}
            >
              Historial →
            </button>
          </div>
          {recentTxs.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--ink3)' }}>
              No hay movimientos todavía
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {recentTxs.map((tx) => {
                const cat = data.categories.find((c) => c.id === tx.categoryId);
                const acc = data.accounts.find((a) => a.id === tx.accountId);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0"
                        style={{ background: 'var(--glass2)' }}
                      >
                        {tx.type === 'transfer' ? '🔄' : cat?.icon || '💸'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>
                          {tx.description}
                        </p>
                        <p className="text-[11px] truncate" style={{ color: 'var(--ink3)' }}>
                          {formatShortDate(tx.date)} · {acc?.name || ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className="font-num text-xs font-bold shrink-0"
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
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
