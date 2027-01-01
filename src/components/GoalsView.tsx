import React, { useState } from 'react';
import { Plus, Trophy, Pencil, Trash2, PiggyBank } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, SavingsGoal } from '../types';
import { convertCurrency, daysUntil, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

const GOAL_ICONS = ['🛡️', '✈️', '🏠', '🚗', '💻', '🎓', '💍', '📈', '🎯', '🏖️'];
const GOAL_COLORS = ['#E0354F', '#7FD1A8', '#F0B866', '#9DB8F0', '#C49BDF', '#72C2C2'];

export const GoalsView: React.FC = () => {
  const { data, accounts, saveGoal, deleteGoal, contributeToGoal } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);

  const [contributing, setContributing] = useState<SavingsGoal | null>(null);
  const [contribAmt, setContribAmt] = useState('');
  const [contribAcc, setContribAcc] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());
  const [linkTx, setLinkTx] = useState(true);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [deadline, setDeadline] = useState('');
  const [icon, setIcon] = useState('🛡️');
  const [color, setColor] = useState('#E0354F');
  const [linkedAccountId, setLinkedAccountId] = useState('');

  const openNew = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setCurrency(primaryCurrency);
    setDeadline('');
    setIcon('🎯');
    setColor('#E0354F');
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Fondo de emergencia, viajes, compras grandes o inversiones con plan mensual
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nueva Meta
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Total Ahorrado en Metas</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {formatMoney(totalSaved, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-white/75 mt-1">{data.goals.length} objetivos activos</p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Objetivo Global
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--ink)' }}>
            {formatMoney(totalTarget, primaryCurrency, privacyMode)}{' '}
            <span className="text-sm font-bold" style={{ color: 'var(--ok)' }}>
              ({totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}%)
            </span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Avance acumulado total
          </p>
        </div>
      </div>

      {data.goals.length === 0 ? (
        <div className="rb-box p-12 text-center" style={{ color: 'var(--ink3)' }}>
          <Trophy className="w-9 h-9 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            Define tu primera meta de ahorro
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
              <div key={g.id} className="rb-box p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                      style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
                    >
                      {g.icon}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold truncate" style={{ color: 'var(--ink)' }}>
                        {g.name}
                      </h4>
                      <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                        {g.deadline ? `Fecha meta: ${formatFullDate(g.deadline)}` : 'Sin fecha límite'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(g)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--ink3)' }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar meta "${g.name}"?`)) deleteGoal(g.id);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--bad)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-num font-bold" style={{ color: 'var(--ink)' }}>
                      {formatMoney(g.currentAmount, g.currency, privacyMode)}
                    </span>
                    <span className="font-num" style={{ color: 'var(--ink3)' }}>
                      Meta: {formatMoney(g.targetAmount, g.currency, privacyMode)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.min(100, pct)}%`, background: g.color }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2" style={{ borderTop: '1px solid var(--line)' }}>
                  <p className="text-xs" style={{ color: 'var(--ink2)' }}>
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
                      setContribAcc(accounts[0]?.id || '');
                      setContribDate(getTodayISO());
                      setLinkTx(true);
                    }}
                    className="rb-btn h-9 px-3.5 text-xs"
                  >
                    <PiggyBank className="w-4 h-4" /> Aportar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Meta de Ahorro' : 'Nueva Meta de Ahorro'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Nombre</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="rb-input text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Objetivo</label>
              <input type="number" step="0.01" min="1" required value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} className="rb-input font-num font-bold text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Ahorrado</label>
              <input type="number" step="0.01" min="0" value={currentAmount} onChange={(e) => setCurrentAmount(e.target.value)} className="rb-input font-num text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Moneda</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="rb-input text-sm">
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
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Fecha objetivo</label>
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="rb-input text-sm" />
            </div>
            {accounts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Cuenta vinculada</label>
                <select value={linkedAccountId} onChange={(e) => setLinkedAccountId(e.target.value)} className="rb-input text-sm">
                  <option value="">Ninguna</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>Ícono</label>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className="w-9 h-9 rounded-xl text-lg flex items-center justify-center"
                  style={
                    icon === ic
                      ? { background: 'rgba(181,18,44,0.22)', border: '1px solid var(--hanko-hi)' }
                      : { background: 'var(--glass2)', border: '1px solid var(--line)' }
                  }
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>Color</label>
            <div className="flex gap-2.5">
              {GOAL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="w-7 h-7 rounded-full transition-transform"
                  style={{
                    backgroundColor: c,
                    transform: color === c ? 'scale(1.22)' : 'scale(1)',
                    boxShadow: color === c ? '0 0 0 2px var(--ink)' : 'none',
                  }}
                />
              ))}
            </div>
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            {editing ? 'Guardar Cambios' : 'Crear Meta'}
          </button>
        </form>
      </Modal>

      <Modal open={!!contributing} onClose={() => setContributing(null)} title={`Aportar a: ${contributing?.name || ''}`}>
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Monto a aportar</label>
            <input type="number" step="0.01" min="0.01" required autoFocus value={contribAmt} onChange={(e) => setContribAmt(e.target.value)} className="rb-input font-num text-xl font-extrabold py-3" />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink2)' }}>
            <input type="checkbox" checked={linkTx} onChange={(e) => setLinkTx(e.target.checked)} style={{ accentColor: 'var(--hanko)' }} />
            Descontar / transferir desde una cuenta automáticamente
          </label>
          {linkTx && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {accounts.length > 1 && (
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Cuenta origen</label>
                  <select value={contribAcc} onChange={(e) => setContribAcc(e.target.value)} className="rb-input text-sm">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.icon} {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Fecha</label>
                <input type="date" value={contribDate} onChange={(e) => setContribDate(e.target.value)} className="rb-input text-sm" />
              </div>
            </div>
          )}
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Sumar Aporte
          </button>
        </form>
      </Modal>
    </div>
  );
};
