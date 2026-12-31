import React, { useState } from 'react';
import { Plus, Trophy, Pencil, Trash2, PiggyBank } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, SavingsGoal } from '../types';
import { convertCurrency, daysUntil, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

const GOAL_ICONS = ['🛡️', '✈️', '🏠', '🚗', '💻', '🎓', '💍', '📈', '🎯', '🏖️'];
const GOAL_COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

export const GoalsView: React.FC = () => {
  const { data, saveGoal, deleteGoal, contributeToGoal } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);

  const [contributing, setContributing] = useState<SavingsGoal | null>(null);
  const [contribAmt, setContribAmt] = useState('');
  const [contribAcc, setContribAcc] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());
  const [linkTx, setLinkTx] = useState(true);

  // Form
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [deadline, setDeadline] = useState('');
  const [icon, setIcon] = useState('🛡️');
  const [color, setColor] = useState('#10b981');
  const [linkedAccountId, setLinkedAccountId] = useState('');

  const openNew = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setCurrency(primaryCurrency);
    setDeadline('');
    setIcon('🎯');
    setColor('#10b981');
    setLinkedAccountId('');
    setModalOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditing(g);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setCurrency(g.currency);
    setDeadline(g.deadline || '');
    setIcon(g.icon);
    setColor(g.color);
    setLinkedAccountId(g.linkedAccountId || '');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    if (!name.trim() || !target || target <= 0) return;
    saveGoal({
      id: editing?.id,
      name: name.trim(),
      targetAmount: target,
      currentAmount: parseFloat(currentAmount) || 0,
      currency,
      deadline: deadline || undefined,
      icon,
      color,
      linkedAccountId: linkedAccountId || undefined,
    });
    setModalOpen(false);
  };

  const handleContribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributing) return;
    const amt = parseFloat(contribAmt);
    if (!amt || amt <= 0) return;
    contributeToGoal(contributing.id, amt, linkTx ? contribAcc : undefined, contribDate);
    setContributing(null);
  };

  const totalSaved = data.goals.reduce(
    (s, g) => s + convertCurrency(g.currentAmount, g.currency, primaryCurrency, data.settings),
    0
  );
  const totalTarget = data.goals.reduce(
    (s, g) => s + convertCurrency(g.targetAmount, g.currency, primaryCurrency, data.settings),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Metas de Ahorro</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fondo de emergencia, viajes, compras grandes o inversiones con plan mensual automático
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Nueva Meta
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Total Ahorrado en Metas</p>
          <p className="text-2xl font-extrabold font-mono-num text-emerald-500 mt-1">
            {formatMoney(totalSaved, primaryCurrency, privacyMode)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Objetivo Global</p>
          <p className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatMoney(totalTarget, primaryCurrency, privacyMode)}{' '}
            <span className="text-sm font-semibold text-emerald-500">
              ({totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}%)
            </span>
          </p>
        </div>
      </div>

      {/* Goals Grid */}
      {data.goals.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <Trophy className="w-9 h-9 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Define tu primera meta de ahorro
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Por ejemplo: Fondo de Emergencia (3 a 6 meses de gastos), Viaje, Auto o Inicial de departamento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);
            const daysLeft = g.deadline ? daysUntil(g.deadline) : null;
            const monthsLeft = daysLeft && daysLeft > 0 ? Math.max(1, daysLeft / 30) : null;
            const monthlyNeeded = monthsLeft && remaining > 0 ? remaining / monthsLeft : null;

            return (
              <div
                key={g.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                      style={{ backgroundColor: `${g.color}20` }}
                    >
                      {g.icon}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-white truncate">{g.name}</h4>
                      <p className="text-xs text-slate-500">
                        {g.deadline ? `Fecha meta: ${formatFullDate(g.deadline)}` : 'Sin fecha límite'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(g)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar meta "${g.name}"?`)) deleteGoal(g.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {formatMoney(g.currentAmount, g.currency, privacyMode)}
                    </span>
                    <span className="font-mono-num text-slate-500">
                      Meta: {formatMoney(g.targetAmount, g.currency, privacyMode)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.min(100, pct)}%`, backgroundColor: g.color }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <p className="text-xs text-slate-500">
                    {remaining <= 0
                      ? '🎉 ¡Meta cumplida!'
                      : monthlyNeeded
                        ? `Sugerido: ${formatMoney(monthlyNeeded, g.currency, privacyMode)}/mes`
                        : `Falta: ${formatMoney(remaining, g.currency, privacyMode)}`}
                  </p>
                  <button
                    onClick={() => {
                      setContributing(g);
                      setContribAmt('');
                      setContribAcc(data.accounts[0]?.id || '');
                      setContribDate(getTodayISO());
                      setLinkTx(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                  >
                    <PiggyBank className="w-4 h-4" /> Aportar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Meta de Ahorro' : 'Nueva Meta de Ahorro'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Nombre de la meta</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Fondo de Emergencia, Viaje a Cusco, Laptop..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Objetivo</label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ahorrado hoy</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Moneda</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                <option value="PEN">PEN</option>
                <option value="USD">USD</option>
                <option value="COP">COP</option>
                <option value="MXN">MXN</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Fecha objetivo (opcional)</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta ahorro vinculada (opc.)</label>
              <select
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                <option value="">Ninguna</option>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Ícono</label>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center border ${
                    icon === ic
                      ? 'border-emerald-500 bg-emerald-500/15'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Color</label>
            <div className="flex gap-2">
              {GOAL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            {editing ? 'Guardar Cambios' : 'Crear Meta'}
          </button>
        </form>
      </Modal>

      {/* Contribute Modal */}
      <Modal
        open={!!contributing}
        onClose={() => setContributing(null)}
        title={`Aportar a: ${contributing?.name || ''}`}
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Monto a aportar</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={contribAmt}
              onChange={(e) => setContribAmt(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={linkTx}
              onChange={(e) => setLinkTx(e.target.checked)}
              className="rounded text-emerald-500"
            />
            Descontar / transferir desde una cuenta automáticamente
          </label>
          {linkTx && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Cuenta origen</label>
                <select
                  value={contribAcc}
                  onChange={(e) => setContribAcc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Fecha</label>
                <input
                  type="date"
                  value={contribDate}
                  onChange={(e) => setContribDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
            </div>
          )}
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Sumar Aporte
          </button>
        </form>
      </Modal>
    </div>
  );
};
