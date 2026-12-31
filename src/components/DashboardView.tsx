import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Wallet,
  Target,
  Trophy,
  HandCoins,
  Tv,
  Repeat,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { NavTab, TransactionType } from '../types';
import { RecurringQuickMode } from './RecurringQuickModal';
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
  onOpenRecurring: (mode: RecurringQuickMode) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedMonth,
  onSelectMonth,
  onNavigate,
  onOpenNewTx,
  onOpenRecurring,
}) => {
  const { data, payBill } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;
  const [chartMode, setChartMode] = useState<'flow' | 'expense'>('flow');

  const toPrimary = (amount: number, cur = primaryCurrency) =>
    convertCurrency(amount, cur, primaryCurrency, data.settings);

  // 1. Net Worth & Vitals
  const { netWorth, totalAssets, totalDebt, owedToMe } = useMemo(() => {
    let assets = 0;
    let cardDebt = 0;
    for (const acc of data.accounts) {
      if (!acc.includeInNetWorth) continue;
      const val = toPrimary(acc.balance, acc.currency);
      if (acc.type === 'credit_card') cardDebt += val;
      else assets += val;
    }
    const loansOwed = data.debts
      .filter((d) => d.direction === 'i_owe')
      .reduce((sum, d) => sum + toPrimary(Math.max(0, d.totalAmount - d.paidAmount), d.currency), 0);
    const receivable = data.debts
      .filter((d) => d.direction === 'owed_to_me')
      .reduce((sum, d) => sum + toPrimary(Math.max(0, d.totalAmount - d.paidAmount), d.currency), 0);

    return {
      totalAssets: assets,
      totalDebt: cardDebt + loansOwed,
      owedToMe: receivable,
      netWorth: assets - cardDebt - loansOwed,
    };
  }, [data.accounts, data.debts, data.settings]);

  // 2. Month Cashflow & Categories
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

  // 3. Upcoming Bills
  const upcomingBills = useMemo(() => {
    return data.bills
      .filter((b) => b.status === 'pending')
      .map((b) => ({ ...b, days: daysUntil(b.dueDate) }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [data.bills]);

  const pendingBillsMonth = useMemo(() => {
    return upcomingBills
      .filter((b) => b.dueDate.startsWith(selectedMonth) || b.days < 0)
      .reduce((sum, b) => sum + toPrimary(b.amount, b.currency), 0);
  }, [upcomingBills, selectedMonth, data.settings]);

  const { monthlyRecurringTotal, monthlyOnlySubsTotal, monthlyCuotasTotal } = useMemo(() => {
    let all = 0;
    let subs = 0;
    let cuotas = 0;
    data.bills
      .filter((b) => b.status === 'pending' && b.frequency !== 'once')
      .forEach((b) => {
        const base = toPrimary(b.amount, b.currency);
        const mEq =
          b.frequency === 'weekly'
            ? (base * 52) / 12
            : b.frequency === 'biweekly'
              ? (base * 24) / 12
              : b.frequency === 'bimonthly'
                ? base / 2
                : b.frequency === 'yearly'
                  ? base / 12
                  : base;
        all += mEq;
        if (typeof b.remainingInstallments === 'number' && b.remainingInstallments > 0) {
          cuotas += mEq;
        } else if (b.categoryId === 'cat_subscriptions') {
          subs += mEq;
        }
      });
    return {
      monthlyRecurringTotal: Math.round(all * 100) / 100,
      monthlyOnlySubsTotal: Math.round(subs * 100) / 100,
      monthlyCuotasTotal: Math.round(cuotas * 100) / 100,
    };
  }, [data.bills, data.settings]);

  const isBlankState =
    data.transactions.length === 0 &&
    data.bills.length === 0 &&
    data.incomeSources.length === 0;

  const monthBalance = monthIncome - monthExpense;
  const realDisposable = monthBalance - pendingBillsMonth;
  const savingsRate = monthIncome > 0 ? Math.round((monthBalance / monthIncome) * 100) : 0;

  // 4. 6-month Cashflow Series
  const barSeries = useMemo(() => {
    const arr = [];
    for (let i = 5; i >= 0; i--) {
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
        isCurrent: m === selectedMonth,
      });
    }
    const maxVal = Math.max(
      1,
      ...arr.map((a) => (chartMode === 'flow' ? Math.max(a.income, a.expense) : a.expense))
    );
    const hasAnyData = arr.some((a) => a.income > 0 || a.expense > 0);
    return { items: arr, maxVal, hasAnyData };
  }, [data.transactions, selectedMonth, data.settings, chartMode]);

  // 5. Donut Gradient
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

  // 6. Budgets & Recent Transactions
  const budgetStatuses = useMemo(() => {
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    return data.budgets
      .map((b) => {
        const spent = data.transactions
          .filter((t) => t.type === 'expense' && t.categoryId === b.categoryId && t.date.startsWith(selectedMonth))
          .reduce((s, t) => s + toPrimary(t.amount, t.currency), 0);
        const limit = toPrimary(b.limit, b.currency);
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        const cat = catMap.get(b.categoryId);
        return { id: b.id, name: cat?.name || 'Categoría', icon: cat?.icon || '📌', spent, limit, pct };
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

  return (
    <div className="space-y-8">
      {/* SECTION 1: FINANCIAL COMMAND HERO */}
      <section>
        <div className="rb-section-label">
          <span className="w-2 h-2 rounded-full" style={{ background: 'var(--hanko-hi)' }} />
          <span>Resumen Patrimonial y Acciones Rápidas</span>
        </div>
        <div className="rb-box rb-accent-crimson p-6 sm:p-7">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
            {/* Left: Big Net Worth + Vitals */}
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--ink3)' }}>
                  Patrimonio Neto Total
                </span>
                <span className="rb-tag rb-tag-ok">{primaryCurrency}</span>
              </div>

              <p className="font-num text-4xl sm:text-5xl font-extrabold mt-2 tracking-tight" style={{ color: 'var(--ink)' }}>
                {formatMoney(netWorth, primaryCurrency, privacyMode)}
              </p>

              {/* 3 Distinct Vital Pills */}
              <div className="flex flex-wrap items-center gap-2.5 mt-4 text-xs">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl" style={{ background: 'var(--ok-bg)' }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: 'var(--ok)' }} />
                  <span style={{ color: 'var(--ink2)' }}>Cuentas:</span>
                  <strong className="font-num" style={{ color: 'var(--ok)' }}>
                    {formatMoney(totalAssets, primaryCurrency, privacyMode)}
                  </strong>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl" style={{ background: 'var(--bad-bg)' }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: 'var(--bad)' }} />
                  <span style={{ color: 'var(--ink2)' }}>Deudas:</span>
                  <strong className="font-num" style={{ color: 'var(--bad)' }}>
                    {formatMoney(totalDebt, primaryCurrency, privacyMode)}
                  </strong>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl" style={{ background: 'var(--blue-bg)' }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: 'var(--blue)' }} />
                  <span style={{ color: 'var(--ink2)' }}>Por cobrar:</span>
                  <strong className="font-num" style={{ color: 'var(--blue)' }}>
                    {formatMoney(owedToMe, primaryCurrency, privacyMode)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Right: Instant Action Buttons (Clean 2-col grid on mobile, inline flex on sm+) */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full xl:w-auto shrink-0">
              <button onClick={() => onOpenNewTx('expense')} className="rb-btn h-11 sm:h-10 px-4 text-xs sm:text-sm col-span-2 sm:col-span-1">
                <Plus className="w-4 h-4" /> Registrar Gasto
              </button>
              <button
                onClick={() => onOpenNewTx('income')}
                className="rb-btn-ghost h-10 px-3 sm:px-4 text-xs sm:text-sm"
                style={{ borderColor: 'rgba(127,209,168,0.45)', color: 'var(--ok)' }}
              >
                <TrendingUp className="w-4 h-4 shrink-0" /> <span>Ingreso</span>
              </button>
              <button
                onClick={() => onOpenRecurring('expense')}
                className="rb-btn-ghost h-10 px-3 sm:px-4 text-xs sm:text-sm"
                style={{ borderColor: 'rgba(240,184,102,0.5)', color: 'var(--warn)' }}
              >
                <Tv className="w-4 h-4 shrink-0" /> <span>Netflix / Fijos</span>
              </button>
              <button
                onClick={() => onOpenRecurring('income')}
                className="rb-btn-ghost h-10 px-3 sm:px-4 text-xs sm:text-sm"
                style={{ borderColor: 'rgba(157,184,240,0.45)', color: 'var(--blue)' }}
              >
                <Repeat className="w-4 h-4 shrink-0" /> <span>Sueldo fijo</span>
              </button>
              <button onClick={() => onOpenNewTx('transfer')} className="rb-btn-ghost h-10 px-3 sm:px-3.5 text-xs sm:text-sm">
                <ArrowLeftRight className="w-4 h-4 shrink-0" /> <span>Transferir</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* FIRST-TIME 3-STEP GUIDE (Only shown while blank at S/ 0.00) */}
      {isBlankState && (
        <section>
          <div className="rb-section-label">
            <span className="w-2 h-2 rounded-full" style={{ background: 'var(--ok)' }} />
            <span>Empieza en 3 pasos</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <button
              onClick={() => onNavigate('accounts')}
              className="rb-box rb-accent-blue p-4 text-left hover:border-white/30 transition-colors"
            >
              <span className="rb-tag rb-tag-blue mb-2">Paso 1</span>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Cuadra tus cuentas
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
                Pon el saldo real de tu banco, Yape/Plin o efectivo.
              </p>
            </button>
            <button
              onClick={() => onOpenRecurring('income')}
              className="rb-box rb-accent-ok p-4 text-left hover:border-white/30 transition-colors"
            >
              <span className="rb-tag rb-tag-ok mb-2">Paso 2</span>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Agrega tu sueldo / ingreso fijo
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
                Configúralo una vez y cóbralo en 1 clic cada mes.
              </p>
            </button>
            <button
              onClick={() => onOpenRecurring('expense')}
              className="rb-box rb-accent-warn p-4 text-left hover:border-white/30 transition-colors"
            >
              <span className="rb-tag rb-tag-warn mb-2">Paso 3</span>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Agrega tus pagos fijos
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
                Netflix, HBO, Spotify, luz, agua, internet o alquiler.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* SECTION 2: MONTHLY CASHFLOW PULSE */}
      <section>
        <div className="rb-section-label">
          <span className="w-2 h-2 rounded-full" style={{ background: 'var(--ok)' }} />
          <span>Pulso Mensual</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Ingresos */}
          <div className="rb-card rb-accent-ok flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
              Ingresos del Mes
            </span>
            <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}>
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="font-num text-3xl font-extrabold mt-3" style={{ color: 'var(--ok)' }}>
            {formatMoney(monthIncome, primaryCurrency, privacyMode)}
          </p>
          <div className="flex items-center justify-between mt-3 text-xs" style={{ color: 'var(--ink3)' }}>
            <span>Sueldos, bonos y extras</span>
            <button onClick={() => onNavigate('incomes')} className="font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
              Gestionar sueldos →
            </button>
          </div>
        </div>

        {/* Gastos */}
        <div className="rb-card rb-accent-bad flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
              Gastos del Mes
            </span>
            <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'var(--bad-bg)', color: 'var(--bad)' }}>
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="font-num text-3xl font-extrabold mt-3" style={{ color: 'var(--ink)' }}>
            {formatMoney(monthExpense, primaryCurrency, privacyMode)}
          </p>
          <div className="flex items-center justify-between mt-3 text-xs">
            {expDeltaPct !== null ? (
              <span className={`rb-tag ${expDeltaPct > 0 ? 'rb-tag-bad' : 'rb-tag-ok'}`}>
                {expDeltaPct > 0 ? '+' : ''}
                {expDeltaPct}% vs mes ant.
              </span>
            ) : (
              <span style={{ color: 'var(--ink3)' }}>Sin gastos previos</span>
            )}
            <button onClick={() => onNavigate('transactions')} className="font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
              Ver detalle →
            </button>
          </div>
        </div>

        {/* Disponible Libre Real (Crimson Accent Card) */}
        <div className="rb-card-hi flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
              Disponible Libre Real
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white">
              Ahorro {savingsRate}%
            </span>
          </div>
          <p className="font-num text-3xl font-extrabold mt-3 text-white">
            {formatMoney(realDisposable, primaryCurrency, privacyMode)}
          </p>
          <div className="flex items-center justify-between mt-3 text-xs text-white/80">
            <span>Por pagar este mes: {formatMoney(pendingBillsMonth, primaryCurrency, privacyMode)}</span>
            <button onClick={() => onNavigate('bills')} className="font-bold text-white hover:underline">
              Pagos →
            </button>
          </div>
        </div>
        </div>
      </section>

      {/* SECTION 3: ANALYTICS */}
      <section>
        <div className="rb-section-label">
          <span className="w-2 h-2 rounded-full" style={{ background: 'var(--blue)' }} />
          <span>Análisis y Gráficos</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cashflow 6-Month Bar Chart */}
        <div className="lg:col-span-7 rb-box p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Flujo de Caja (Últimos 6 meses)
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                Compara tus ingresos vs gastos mes a mes · toca un mes para verlo
              </p>
            </div>
            <div
              className="flex items-center gap-1 p-1 rounded-full text-[11px] font-bold"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
            >
              <button
                onClick={() => setChartMode('flow')}
                className="px-3 py-1 rounded-full transition-colors"
                style={chartMode === 'flow' ? { background: 'var(--hanko)', color: '#fff' } : { color: 'var(--ink2)' }}
              >
                Ingresos vs Gastos
              </button>
              <button
                onClick={() => setChartMode('expense')}
                className="px-3 py-1 rounded-full transition-colors"
                style={chartMode === 'expense' ? { background: 'var(--hanko)', color: '#fff' } : { color: 'var(--ink2)' }}
              >
                Solo Gastos
              </button>
            </div>
          </div>

          {!barSeries.hasAnyData ? (
            <div className="h-[200px] flex flex-col items-center justify-center text-center rounded-2xl" style={{ background: 'var(--glass2)' }}>
              <p className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>
                Aún no hay movimientos registrados
              </p>
              <p className="text-xs mt-1 max-w-xs" style={{ color: 'var(--ink3)' }}>
                Cuando registres tu primer ingreso o gasto, aquí verás tu evolución mensual automáticamente.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-6 gap-3 items-end h-[200px] pt-6">
                {barSeries.items.map((item) => {
                  const incH = item.income > 0 ? Math.max(8, Math.round((item.income / barSeries.maxVal) * 100)) : 3;
                  const expH = item.expense > 0 ? Math.max(8, Math.round((item.expense / barSeries.maxVal) * 100)) : 3;
                  return (
                    <button
                      key={item.key}
                      onClick={() => onSelectMonth(item.key)}
                      className="h-full flex flex-col justify-end items-center group relative cursor-pointer"
                      title={`${item.label}: Ingresos ${formatMoney(item.income, primaryCurrency, privacyMode)} / Gastos ${formatMoney(item.expense, primaryCurrency, privacyMode)}`}
                    >
                      <div className="w-full max-w-[54px] h-full flex items-end justify-center gap-1.5">
                        {chartMode === 'flow' && (
                          <i className="rb-bar-col rb-bar-col-ok flex-1" style={{ height: `${incH}%` }} />
                        )}
                        <i
                          className="rb-bar-col flex-1"
                          data-cur={item.isCurrent ? 'true' : 'false'}
                          style={{ height: `${expH}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-6 gap-3 mt-2.5 text-center">
                {barSeries.items.map((item) => (
                  <span
                    key={item.key}
                    className="text-xs font-semibold"
                    style={{ color: item.isCurrent ? 'var(--ink)' : 'var(--ink3)' }}
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Category Donut */}
        <div className="lg:col-span-5 rb-box p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Gastos por Categoría
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                En qué se va tu dinero este mes
              </p>
            </div>
            <span className="rb-tag font-num">{categoryBreakdown.length} cat.</span>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center text-center rounded-2xl p-4" style={{ background: 'var(--glass2)' }}>
              <p className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>
                S/ 0.00 gastados este mes
              </p>
              <button onClick={() => onOpenNewTx('expense')} className="rb-btn-ghost mt-3 h-8 text-xs">
                + Agregar primer gasto
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-6 flex-wrap sm:flex-nowrap">
              <div
                className="w-[140px] h-[140px] rounded-full relative flex-none"
                style={{ background: donutGradient }}
              >
                <div
                  className="absolute inset-[26px] rounded-full flex flex-col items-center justify-center text-center px-1"
                  style={{ background: 'var(--donut-hole)' }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
                    Total
                  </span>
                  <span className="font-num text-xs font-extrabold" style={{ color: 'var(--ink)' }}>
                    {formatMoney(monthExpense, primaryCurrency, privacyMode, true)}
                  </span>
                </div>
              </div>
              <div className="flex-1 min-w-[150px] space-y-2.5 max-h-[175px] overflow-y-auto rb-scroll pr-1">
                {categoryBreakdown.slice(0, 6).map((item) => {
                  const pct = monthExpense > 0 ? Math.round((item.value / monthExpense) * 100) : 0;
                  return (
                    <div key={item.id} className="flex items-center gap-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ backgroundColor: item.color }} />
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
        </div>
      </section>

      {/* SECTION 4: OPERATIONAL STRIP */}
      <section>
        <div className="rb-section-label">
          <span className="w-2 h-2 rounded-full" style={{ background: 'var(--warn)' }} />
          <span>Operación Diaria — Pagos Fijos, Cuentas y Movimientos</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Upcoming Bills */}
          <div className="rb-box rb-accent-warn p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4" style={{ color: 'var(--warn)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Fijos y Suscripciones
              </h3>
            </div>
            <button onClick={() => onNavigate('bills')} className="text-xs font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
              Editar todos →
            </button>
          </div>
          {monthlyRecurringTotal > 0 && (
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div
                className="px-3 py-2 rounded-xl text-xs"
                style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}
              >
                <span className="block text-[10px] font-semibold opacity-85">Recurrentes / mes</span>
                <strong className="font-num text-sm">{formatMoney(monthlyRecurringTotal, primaryCurrency, privacyMode)}</strong>
              </div>
              <div
                className="px-3 py-2 rounded-xl text-xs"
                style={{ background: 'rgba(196, 155, 223, 0.14)', color: '#C49BDF' }}
              >
                <span className="block text-[10px] font-semibold opacity-85">
                  {monthlyCuotasTotal > 0 ? 'Susc. / Cuotas' : 'Suscripciones / mes'}
                </span>
                <strong className="font-num text-sm">
                  {monthlyCuotasTotal > 0
                    ? `${formatMoney(monthlyOnlySubsTotal, primaryCurrency, privacyMode)} + ${formatMoney(monthlyCuotasTotal, primaryCurrency, privacyMode)}`
                    : formatMoney(monthlyOnlySubsTotal, primaryCurrency, privacyMode)}
                </strong>
              </div>
            </div>
          )}
          {upcomingBills.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                Sin pagos pendientes programados
              </p>
              <button onClick={() => onNavigate('bills')} className="rb-btn-ghost mt-3 h-8 text-xs">
                + Programar recibo / pago
              </button>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {upcomingBills.slice(0, 4).map((bill) => {
                const cat = data.categories.find((c) => c.id === bill.categoryId);
                const isOverdue = bill.days < 0;
                const isSoon = bill.days >= 0 && bill.days <= 3;
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                        {cat?.icon || '🧾'} {bill.name}
                      </p>
                      <span
                        className={`rb-tag mt-1 ${isOverdue ? 'rb-tag-bad' : isSoon ? 'rb-tag-warn' : 'rb-tag-blue'}`}
                        style={{ padding: '1px 7px', fontSize: '10px' }}
                      >
                        {isOverdue ? `Vencido ${Math.abs(bill.days)}d` : bill.days === 0 ? 'Vence HOY' : formatShortDate(bill.dueDate)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-num text-xs font-bold">
                        {formatMoney(bill.amount, bill.currency, privacyMode)}
                      </span>
                      <button
                        onClick={() => payBill(bill.id, bill.amount, bill.accountId || data.accounts[0]?.id || '')}
                        className="rb-btn h-7 px-2.5 text-[11px]"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Pagar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Accounts */}
        <div className="rb-box rb-accent-blue p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4" style={{ color: 'var(--ok)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Mis Cuentas
              </h3>
            </div>
            <button onClick={() => onNavigate('accounts')} className="text-xs font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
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
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0"
                    style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
                  >
                    {acc.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                      {acc.name}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                      {acc.type === 'credit_card' ? 'Tarjeta de crédito' : acc.currency}
                    </p>
                  </div>
                </div>
                <span
                  className="font-num text-xs font-extrabold shrink-0"
                  style={{ color: acc.type === 'credit_card' && acc.balance > 0 ? 'var(--bad)' : 'var(--ink)' }}
                >
                  {acc.type === 'credit_card' && acc.balance > 0 ? '-' : ''}
                  {formatMoney(acc.balance, acc.currency, privacyMode)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="rb-box rb-accent-crimson p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Últimos Movimientos
            </h3>
            <button onClick={() => onNavigate('transactions')} className="text-xs font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
              Ver todos →
            </button>
          </div>
          {recentTxs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                Aún no hay movimientos registrados
              </p>
              <button onClick={() => onOpenNewTx('expense')} className="rb-btn-ghost mt-3 h-8 text-xs">
                + Registrar primero
              </button>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {recentTxs.map((tx) => {
                const cat = data.categories.find((c) => c.id === tx.categoryId);
                const acc = data.accounts.find((a) => a.id === tx.accountId);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0" style={{ background: 'var(--glass2)' }}>
                        {tx.type === 'transfer' ? '🔄' : cat?.icon || '💸'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                          {tx.description}
                        </p>
                        <p className="text-[11px] truncate" style={{ color: 'var(--ink3)' }}>
                          {formatShortDate(tx.date)} · {acc?.name || ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className="font-num text-xs font-extrabold shrink-0"
                      style={{
                        color: tx.type === 'income' ? 'var(--ok)' : tx.type === 'expense' ? 'var(--bad)' : 'var(--blue)',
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
      </section>

      {/* SECTION 5: PLANNING STRIP */}
      <section>
        <div className="rb-section-label">
          <span className="w-2 h-2 rounded-full" style={{ background: '#C49BDF' }} />
          <span>Planificación — Presupuestos, Metas y Deudas</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Budgets */}
          <div className="rb-box rb-accent-violet p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4" style={{ color: 'var(--hanko-hi)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Presupuestos Mensuales
              </h3>
            </div>
            <button onClick={() => onNavigate('budgets')} className="text-xs font-semibold hover:underline" style={{ color: 'var(--ink2)' }}>
              Configurar →
            </button>
          </div>
          {budgetStatuses.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                Define límites mensuales para controlar tus gastos por categoría
              </p>
              <button onClick={() => onNavigate('budgets')} className="rb-btn-ghost mt-3 h-8 text-xs">
                + Crear presupuesto
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {budgetStatuses.slice(0, 4).map((b) => {
                const over = b.pct > 100;
                const warn = b.pct >= 80 && !over;
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold truncate">{b.icon} {b.name}</span>
                      <span className="font-num font-bold flex items-center gap-1" style={{ color: over ? 'var(--bad)' : warn ? 'var(--warn)' : 'var(--ok)' }}>
                        {over && <AlertTriangle className="w-3.5 h-3.5" />}
                        {b.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.min(100, b.pct)}%`, background: over ? 'var(--hanko-hi)' : warn ? 'var(--warn)' : 'var(--ok)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Goals & Debts Quick Overview */}
        <div className="rb-box p-5 grid grid-cols-2 gap-4">
          <button
            onClick={() => onNavigate('goals')}
            className="text-left p-4 rounded-2xl transition-colors"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
          >
            <Trophy className="w-5 h-5 mb-2" style={{ color: 'var(--warn)' }} />
            <p className="text-xs font-semibold" style={{ color: 'var(--ink2)' }}>
              Metas de Ahorro
            </p>
            <p className="font-num text-xl font-extrabold mt-1" style={{ color: 'var(--ink)' }}>
              {data.goals.length}
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--ink3)' }}>
              {data.goals.length > 0 ? 'Ver progreso →' : '+ Crear meta'}
            </p>
          </button>

          <button
            onClick={() => onNavigate('debts')}
            className="text-left p-4 rounded-2xl transition-colors"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
          >
            <HandCoins className="w-5 h-5 mb-2" style={{ color: 'var(--blue)' }} />
            <p className="text-xs font-semibold" style={{ color: 'var(--ink2)' }}>
              Deudas y Cobros
            </p>
            <p className="font-num text-xl font-extrabold mt-1" style={{ color: 'var(--ink)' }}>
              {data.debts.length}
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--ink3)' }}>
              {data.debts.length > 0 ? 'Gestionar →' : '+ Registrar deuda'}
            </p>
          </button>
        </div>
        </div>
      </section>
    </div>
  );
};
