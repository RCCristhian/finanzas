import React, { useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarClock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Cloud,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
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
  onNavigate: (tab: NavTab) => void;
  onOpenNewTx: (type?: TransactionType) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedMonth,
  onNavigate,
  onOpenNewTx,
}) => {
  const { data, syncConfig, payBill, loadDemoDataset, updateSettings } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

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

  // Selected Month Income, Expense, Balance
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
    const breakdown = Object.entries(catTotals)
      .map(([catId, total]) => {
        const cat = catMap.get(catId);
        return {
          id: catId,
          name: cat?.name || 'Otros',
          icon: cat?.icon || '📦',
          color: cat?.color || '#64748b',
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

  // Pending bills for the selected month or overdue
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

  // Last 6 months cashflow chart
  const cashflowChart = useMemo(() => {
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      months.push(shiftMonth(selectedMonth, -i));
    }
    return months.map((m) => {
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
      return {
        month: label.charAt(0).toUpperCase() + label.slice(1),
        Ingresos: Math.round(ing * 100) / 100,
        Gastos: Math.round(gas * 100) / 100,
      };
    });
  }, [data.transactions, selectedMonth, data.settings]);

  // Budget progress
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

  const isEmptyState = data.transactions.length === 0 && !data.settings.dismissedWelcome;
  const expDeltaPct =
    prevMonthExpense > 0
      ? Math.round(((monthExpense - prevMonthExpense) / prevMonthExpense) * 100)
      : null;

  return (
    <div className="space-y-5">
      {/* Welcome Onboarding Banner if empty */}
      {isEmptyState && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-sky-500/15 border border-emerald-500/30 p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-4 h-4" /> Bienvenido a tu Control Financiero
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Todo listo para llevar el control exacto de tu dinero
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Empieza agregando tu sueldo, tus cuentas o tu primer gasto. También puedes conectar la{' '}
                <strong>Sincronización en la Nube</strong> para verlo en tu celular, tablet y PC al instante.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                onClick={() => onOpenNewTx('income')}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold shadow-sm"
              >
                + Registrar Sueldo / Ingreso
              </button>
              <button
                onClick={loadDemoDataset}
                className="px-4 py-2.5 rounded-xl bg-white/80 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-sm font-semibold"
              >
                Probar con datos de ejemplo
              </button>
              <button
                onClick={() => updateSettings({ dismissedWelcome: true })}
                className="px-3 py-2.5 rounded-xl text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Ocultar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Sync Promo Banner if not connected yet */}
      {!syncConfig && (
        <button
          onClick={() => onNavigate('settings')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-sky-500/10 hover:bg-sky-500/15 border border-sky-500/25 text-left transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5 text-sky-500 dark:text-sky-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                ¿Quieres consultar tus finanzas en tu celular, tablet y PC?
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Activa tu bóveda privada en la nube con código QR en 1 minuto (100% gratis y privado).
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
            Conectar <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* 4 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Patrimonio Neto */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Patrimonio Neto
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white">
            {formatMoney(netWorth, primaryCurrency, privacyMode)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Activos: {formatMoney(totalAssets, primaryCurrency, privacyMode, true)}</span>
            {(totalCardDebt + totalOtherDebts) > 0 && (
              <span className="text-rose-500 font-medium">
                Deuda: {formatMoney(totalCardDebt + totalOtherDebts, primaryCurrency, privacyMode, true)}
              </span>
            )}
          </div>
        </div>

        {/* Ingresos del mes */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ingresos del Mes
            </span>
            <div className="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-500 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400">
            {formatMoney(monthIncome, primaryCurrency, privacyMode)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Sueldos, bonos y extras</span>
            <button
              onClick={() => onOpenNewTx('income')}
              className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
            >
              + Ingreso
            </button>
          </div>
        </div>

        {/* Gastos del mes */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Gastos del Mes
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold font-mono-num text-rose-600 dark:text-rose-400">
            {formatMoney(monthExpense, primaryCurrency, privacyMode)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {expDeltaPct !== null
                ? `${expDeltaPct > 0 ? '+' : ''}${expDeltaPct}% vs mes ant.`
                : 'Sin historial previo'}
            </span>
            <button
              onClick={() => onOpenNewTx('expense')}
              className="text-rose-500 font-semibold hover:underline"
            >
              + Gasto
            </button>
          </div>
        </div>

        {/* Disponible Real / Balance */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Balance Libre Real
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-2xl font-extrabold font-mono-num ${
              realDisposable >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(realDisposable, primaryCurrency, privacyMode)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Por pagar: {formatMoney(pendingBillsThisMonth, primaryCurrency, privacyMode, true)}
            </span>
            <span
              className={`font-semibold ${
                savingsRate >= 20
                  ? 'text-emerald-500'
                  : savingsRate > 0
                    ? 'text-amber-500'
                    : 'text-rose-500'
              }`}
            >
              Ahorro {savingsRate}%
            </span>
          </div>
        </div>
      </div>

      {/* Upcoming Bills Alert Strip + Quick Pay */}
      {upcomingBills.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-amber-500" />
              <h3 className="font-bold text-slate-900 dark:text-white">
                Próximos Pagos Pendientes
              </h3>
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                {upcomingBills.length}
              </span>
            </div>
            <button
              onClick={() => onNavigate('bills')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
            >
              Ver todos <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {upcomingBills.slice(0, 3).map((bill) => {
              const cat = data.categories.find((c) => c.id === bill.categoryId);
              const isOverdue = bill.days < 0;
              const isSoon = bill.days >= 0 && bill.days <= 3;
              return (
                <div
                  key={bill.id}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                    isOverdue
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : isSoon
                        ? 'bg-amber-500/10 border-amber-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span>{cat?.icon || '🧾'}</span>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {bill.name}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isOverdue ? (
                        <span className="text-rose-500 font-semibold">
                          Vencido hace {Math.abs(bill.days)}d
                        </span>
                      ) : bill.days === 0 ? (
                        <span className="text-amber-500 font-semibold">Vence HOY</span>
                      ) : (
                        `Vence ${formatShortDate(bill.dueDate)} (en ${bill.days}d)`
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono-num text-slate-900 dark:text-white">
                      {formatMoney(bill.amount, bill.currency, privacyMode)}
                    </p>
                    <button
                      onClick={() =>
                        payBill(
                          bill.id,
                          bill.amount,
                          bill.accountId || data.accounts[0]?.id || ''
                        )
                      }
                      className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold transition-colors"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Pagar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cashflow 6 months */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">
                Flujo de Caja (Últimos 6 meses)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparativa mensual de ingresos vs gastos en {primaryCurrency}
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflowChart} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v) => (privacyMode ? '•••' : `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: '12px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  formatter={(value) => formatMoney(Number(value || 0), primaryCurrency, privacyMode)}
                />
                <Bar dataKey="Ingresos" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Gastos" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Donut */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">
                Gastos por Categoría
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distribución del mes</p>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-400">
              <p className="text-sm">Sin gastos registrados este mes</p>
              <button
                onClick={() => onOpenNewTx('expense')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-500 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar primer gasto
              </button>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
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
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {categoryBreakdown.slice(0, 6).map((item) => {
                  const pct = monthExpense > 0 ? Math.round((item.value / monthExpense) * 100) : 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {item.icon} {item.name}
                        </span>
                      </div>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white shrink-0">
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

      {/* Bottom 3-column summary: Accounts, Budgets, Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Accounts Summary */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 dark:text-white">Mis Cuentas</h3>
            <button
              onClick={() => onNavigate('accounts')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Gestionar
            </button>
          </div>
          <div className="space-y-2.5">
            {data.accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0"
                    style={{ backgroundColor: `${acc.color}20` }}
                  >
                    {acc.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {acc.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {acc.type === 'credit_card' ? 'Deuda tarjeta' : acc.currency}
                    </p>
                  </div>
                </div>
                <p
                  className={`text-sm font-bold font-mono-num shrink-0 ${
                    acc.type === 'credit_card' && acc.balance > 0
                      ? 'text-rose-500'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {acc.type === 'credit_card' && acc.balance > 0 ? '-' : ''}
                  {formatMoney(acc.balance, acc.currency, privacyMode)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Budgets Progress */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 dark:text-white">Presupuestos</h3>
            <button
              onClick={() => onNavigate('budgets')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Configurar
            </button>
          </div>
          {budgetStatuses.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <p>Aún no defines límites de gasto.</p>
              <button
                onClick={() => onNavigate('budgets')}
                className="mt-2 text-emerald-500 font-semibold hover:underline"
              >
                + Crear presupuesto mensual
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {budgetStatuses.slice(0, 5).map((b) => {
                const over = b.pct > 100;
                const warn = b.pct >= 80 && !over;
                return (
                  <div key={b.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {b.icon} {b.name}
                      </span>
                      <span className="font-mono-num font-semibold flex items-center gap-1">
                        {over && <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />}
                        <span className={over ? 'text-rose-500' : 'text-slate-600 dark:text-slate-300'}>
                          {b.pct}%
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-rose-500' : warn ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(b.pct, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400 mt-0.5 font-mono-num">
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
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 dark:text-white">Últimos Movimientos</h3>
            <button
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Ver todos
            </button>
          </div>
          {recentTxs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No hay movimientos todavía.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentTxs.map((tx) => {
                const cat = data.categories.find((c) => c.id === tx.categoryId);
                const acc = data.accounts.find((a) => a.id === tx.accountId);
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-2.5 py-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-sm shrink-0">
                        {tx.type === 'transfer' ? '🔄' : cat?.icon || '💸'}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatShortDate(tx.date)} · {acc?.name || ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold font-mono-num shrink-0 ${
                        tx.type === 'income'
                          ? 'text-emerald-500'
                          : tx.type === 'expense'
                            ? 'text-rose-500'
                            : 'text-sky-500'
                      }`}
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
