import React, { useState, useMemo } from 'react';
import { Plus, Trash2, AlertTriangle, Target } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { convertCurrency, formatMoney } from '../utils/format';
import { useToday } from '../utils/today';

interface BudgetsViewProps {
  selectedMonth: string;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({ selectedMonth }) => {
  const { data, saveBudget, deleteBudget } = useFinance();
  const today = useToday();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [limit, setLimit] = useState('');

  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense' && !c.hidden),
    [data.categories]
  );

  const daysLeft = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const now = new Date();
    const lastDay = new Date(y, m, 0).getDate();
    if (now.getFullYear() === y && now.getMonth() + 1 === m) {
      return Math.max(1, lastDay - now.getDate() + 1);
    }
    return lastDay;
  }, [selectedMonth, today]);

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
        .filter((t) => t.type === 'expense' && t.categoryId === b.categoryId && t.date.startsWith(selectedMonth))
        .reduce((s, t) => s + convertCurrency(t.amount, t.currency, primaryCurrency, data.settings), 0);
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
    saveBudget({ categoryId, limit: num, currency: primaryCurrency });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Topes mensuales por categoría y evaluación en vivo 50 / 30 / 20
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Definir Presupuesto
        </button>
      </div>

      {/* 50/30/20 Health Box */}
      <div className="rb-box p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Salud Financiera — Regla 50 / 30 / 20
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
              Ideal: ≤50% Necesidades, ≤30% Deseos, ≥20% Ahorro
            </p>
          </div>
          <span className="rb-tag font-num">
            Base ingresos: {formatMoney(rule503020.income, primaryCurrency, privacyMode)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {[
            {
              title: 'Necesidades (≤50%)',
              val: rule503020.needs,
              pct: rule503020.needsPct,
              color: rule503020.needsPct > 55 ? 'var(--hanko-hi)' : 'var(--blue)',
            },
            {
              title: 'Deseos / Estilo (≤30%)',
              val: rule503020.wants,
              pct: rule503020.wantsPct,
              color: rule503020.wantsPct > 35 ? 'var(--warn)' : '#C49BDF',
            },
            {
              title: 'Ahorro / Excedente (≥20%)',
              val: rule503020.savings,
              pct: rule503020.savingsPct,
              color: rule503020.savingsPct >= 20 ? 'var(--ok)' : 'var(--warn)',
            },
          ].map((b) => (
            <div key={b.title} className="rb-card p-4">
              <div className="flex justify-between text-xs font-semibold mb-2">
                <span style={{ color: 'var(--ink2)' }}>{b.title}</span>
                <span className="font-num font-bold">{b.pct}%</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden mb-2.5" style={{ background: 'var(--line)' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, b.pct)}%`, background: b.color }} />
              </div>
              <p className="font-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                {formatMoney(b.val, primaryCurrency, privacyMode)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {budgetRows.length === 0 ? (
        <div className="rb-box p-12 text-center" style={{ color: 'var(--ink3)' }}>
          <Target className="w-9 h-9 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            No tienes presupuestos definidos
          </p>
          <p className="text-xs mt-1">
            Asigna un tope mensual a Alimentación, Salidas o Compras para saber cuánto puedes gastar al día.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between text-xs px-1" style={{ color: 'var(--ink3)' }}>
            <span>
              Total presupuestado:{' '}
              <strong className="font-num" style={{ color: 'var(--ink)' }}>
                {formatMoney(totalBudgeted, primaryCurrency, privacyMode)}
              </strong>
            </span>
            <span>
              Ejecutado:{' '}
              <strong className="font-num" style={{ color: 'var(--ink)' }}>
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
                <div key={row.id} className="rb-box p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl">{row.catIcon}</span>
                      <div className="min-w-0">
                        <h4 className="font-bold truncate" style={{ color: 'var(--ink)' }}>
                          {row.catName}
                        </h4>
                        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                          {over
                            ? `Excedido por ${formatMoney(Math.abs(row.remaining), primaryCurrency, privacyMode)}`
                            : `Disponible: ${formatMoney(row.remaining, primaryCurrency, privacyMode)} (${formatMoney(row.dailySafe, primaryCurrency, privacyMode)}/día)`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`rb-tag font-num ${over ? 'rb-tag-bad' : warn ? 'rb-tag-warn' : 'rb-tag-ok'}`}>
                        {over && <AlertTriangle className="w-3.5 h-3.5" />}
                        {row.pct}%
                      </span>
                      <button
                        onClick={() => deleteBudget(row.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                        style={{ color: 'var(--bad)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(row.pct, 100)}%`,
                        background: over ? 'var(--hanko-hi)' : warn ? 'var(--warn)' : 'var(--ok)',
                      }}
                    />
                  </div>

                  <div className="flex justify-between text-xs font-num" style={{ color: 'var(--ink3)' }}>
                    <span>Gastado: {formatMoney(row.spent, primaryCurrency, privacyMode)}</span>
                    <span>Tope: {formatMoney(row.limitVal, primaryCurrency, privacyMode)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Definir Presupuesto Mensual"
        subtitle={`Se aplicará en ${primaryCurrency} sobre los gastos del mes`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Categoría de gasto
            </label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="rb-input text-sm">
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Límite mensual ({primaryCurrency})
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="Ej. 800.00"
              className="rb-input font-num text-xl font-extrabold py-3"
            />
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Guardar Presupuesto
          </button>
        </form>
      </Modal>
    </div>
  );
};
