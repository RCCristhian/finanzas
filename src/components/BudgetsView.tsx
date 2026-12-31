import React, { useState, useMemo } from 'react';
import { Plus, Trash2, AlertTriangle, Target } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { convertCurrency, formatMoney } from '../utils/format';

interface BudgetsViewProps {
  selectedMonth: string;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({ selectedMonth }) => {
  const { data, saveBudget, deleteBudget } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [limit, setLimit] = useState('');

  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense'),
    [data.categories]
  );

  // Days left in selected month (for daily recommended spend)
  const daysLeft = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const now = new Date();
    const lastDay = new Date(y, m, 0).getDate();
    if (now.getFullYear() === y && now.getMonth() + 1 === m) {
      return Math.max(1, lastDay - now.getDate() + 1);
    }
    return lastDay;
  }, [selectedMonth]);

  // 50/30/20 breakdown
  const rule503020 = useMemo(() => {
    let income = 0;
    let needs = 0;
    let wants = 0;
    const catMap = new Map(data.categories.map((c) => [c.id, c]));

    for (const tx of data.transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      const val = convertCurrency(tx.amount, tx.currency, primaryCurrency, data.settings);
      if (tx.type === 'income') income += val;
      if (tx.type === 'expense') {
        const bucket = catMap.get(tx.categoryId)?.bucket || 'wants';
        if (bucket === 'needs') needs += val;
        else if (bucket === 'wants') wants += val;
      }
    }
    const savings = Math.max(0, income - needs - wants);
    return {
      income,
      needs,
      wants,
      savings,
      needsPct: income > 0 ? Math.round((needs / income) * 100) : 0,
      wantsPct: income > 0 ? Math.round((wants / income) * 100) : 0,
      savingsPct: income > 0 ? Math.round((savings / income) * 100) : 0,
    };
  }, [data.transactions, data.categories, selectedMonth, primaryCurrency, data.settings]);

  const budgetRows = useMemo(() => {
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    return data.budgets.map((b) => {
      const cat = catMap.get(b.categoryId);
      const spent = data.transactions
        .filter(
          (t) =>
            t.type === 'expense' &&
            t.categoryId === b.categoryId &&
            t.date.startsWith(selectedMonth)
        )
        .reduce(
          (s, t) => s + convertCurrency(t.amount, t.currency, primaryCurrency, data.settings),
          0
        );
      const limitVal = convertCurrency(b.limit, b.currency, primaryCurrency, data.settings);
      const remaining = limitVal - spent;
      const pct = limitVal > 0 ? Math.round((spent / limitVal) * 100) : 0;
      return {
        ...b,
        catName: cat?.name || 'Categoría',
        catIcon: cat?.icon || '📌',
        spent,
        limitVal,
        remaining,
        pct,
        dailySafe: remaining > 0 ? remaining / daysLeft : 0,
      };
    });
  }, [data.budgets, data.transactions, data.categories, selectedMonth, primaryCurrency, data.settings, daysLeft]);

  const totalBudgeted = budgetRows.reduce((s, r) => s + r.limitVal, 0);
  const totalBudgetSpent = budgetRows.reduce((s, r) => s + r.spent, 0);

  const openNew = () => {
    setCategoryId(expenseCategories[0]?.id || '');
    setLimit('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(limit);
    if (!categoryId || !num || num <= 0) return;
    saveBudget({
      categoryId,
      limit: num,
      currency: primaryCurrency,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Presupuestos Mensuales
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pon topes mensuales por categoría y monitorea tu regla 50 / 30 / 20
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Definir Presupuesto
        </button>
      </div>

      {/* 50/30/20 Health Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white">
              Salud Financiera — Regla 50 / 30 / 20
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ideal: ≤50% Necesidades, ≤30% Deseos/Gustos, ≥20% Ahorro e Inversión
            </p>
          </div>
          <span className="text-xs font-mono-num text-slate-500">
            Base ingresos mes: <strong>{formatMoney(rule503020.income, primaryCurrency, privacyMode)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Necesidades (Meta ≤50%)',
              val: rule503020.needs,
              pct: rule503020.needsPct,
              target: 50,
              color: rule503020.needsPct > 55 ? 'bg-rose-500' : 'bg-sky-500',
            },
            {
              title: 'Deseos / Estilo de vida (Meta ≤30%)',
              val: rule503020.wants,
              pct: rule503020.wantsPct,
              target: 30,
              color: rule503020.wantsPct > 35 ? 'bg-amber-500' : 'bg-violet-500',
            },
            {
              title: 'Ahorro / Excedente (Meta ≥20%)',
              val: rule503020.savings,
              pct: rule503020.savingsPct,
              target: 20,
              color: rule503020.savingsPct >= 20 ? 'bg-emerald-500' : 'bg-amber-500',
            },
          ].map((b) => (
            <div key={b.title} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <div className="flex justify-between text-xs font-semibold mb-1.5">
                <span className="text-slate-600 dark:text-slate-300">{b.title}</span>
                <span className="font-mono-num">{b.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full ${b.color}`}
                  style={{ width: `${Math.min(100, b.pct)}%` }}
                />
              </div>
              <p className="text-sm font-bold font-mono-num text-slate-900 dark:text-white">
                {formatMoney(b.val, primaryCurrency, privacyMode)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Category Budgets */}
      {budgetRows.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <Target className="w-9 h-9 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No tienes presupuestos definidos todavía
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Asigna un tope mensual a Alimentación, Salidas, Transporte o Compras para controlar exactamente cuánto puedes gastar al día.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs px-1 text-slate-500">
            <span>
              Total presupuestado:{' '}
              <strong className="font-mono-num text-slate-900 dark:text-white">
                {formatMoney(totalBudgeted, primaryCurrency, privacyMode)}
              </strong>
            </span>
            <span>
              Ejecutado:{' '}
              <strong className="font-mono-num text-slate-900 dark:text-white">
                {formatMoney(totalBudgetSpent, primaryCurrency, privacyMode)}
              </strong>{' '}
              ({totalBudgeted > 0 ? Math.round((totalBudgetSpent / totalBudgeted) * 100) : 0}%)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {budgetRows.map((row) => {
              const over = row.pct > 100;
              const warn = row.pct >= 80 && !over;
              return (
                <div
                  key={row.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl">{row.catIcon}</span>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white truncate">
                          {row.catName}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {over
                            ? `Excedido por ${formatMoney(Math.abs(row.remaining), primaryCurrency, privacyMode)}`
                            : `Disponible: ${formatMoney(row.remaining, primaryCurrency, privacyMode)} (${formatMoney(row.dailySafe, primaryCurrency, privacyMode)}/día)`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold font-mono-num flex items-center gap-1 ${
                          over
                            ? 'bg-rose-500/15 text-rose-500'
                            : warn
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {over && <AlertTriangle className="w-3.5 h-3.5" />}
                        {row.pct}%
                      </span>
                      <button
                        onClick={() => deleteBudget(row.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        over ? 'bg-rose-500' : warn ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(row.pct, 100)}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-xs font-mono-num text-slate-500">
                    <span>Gastado: {formatMoney(row.spent, primaryCurrency, privacyMode)}</span>
                    <span>Tope: {formatMoney(row.limitVal, primaryCurrency, privacyMode)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Definir Presupuesto Mensual"
        subtitle={`Se aplicará en ${primaryCurrency} sobre los gastos de cada mes`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Categoría de gasto</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Límite mensual ({primaryCurrency})</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="Ej. 800.00"
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Guardar Presupuesto
          </button>
        </form>
      </Modal>
    </div>
  );
};
