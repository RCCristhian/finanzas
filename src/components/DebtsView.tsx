import React, { useState, useMemo } from 'react';
import { Plus, HandCoins, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, Debt, DebtDirection } from '../types';
import { convertCurrency, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

export const DebtsView: React.FC = () => {
  const { data, saveDebt, deleteDebt, recordDebtPayment } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [tab, setTab] = useState<DebtDirection>('i_owe');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);

  // Payment modal
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payAcc, setPayAcc] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payNote, setPayNote] = useState('');
  const [createTx, setCreateTx] = useState(true);

  // Form
  const [direction, setDirection] = useState<DebtDirection>('i_owe');
  const [name, setName] = useState('');
  const [personOrEntity, setPersonOrEntity] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('0');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setDirection(tab);
    setName('');
    setPersonOrEntity('');
    setTotalAmount('');
    setPaidAmount('0');
    setCurrency(primaryCurrency);
    setMonthlyInstallment('');
    setDueDate('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (d: Debt) => {
    setEditing(d);
    setDirection(d.direction);
    setName(d.name);
    setPersonOrEntity(d.personOrEntity);
    setTotalAmount(String(d.totalAmount));
    setPaidAmount(String(d.paidAmount));
    setCurrency(d.currency);
    setMonthlyInstallment(d.monthlyInstallment ? String(d.monthlyInstallment) : '');
    setDueDate(d.dueDate || '');
    setNotes(d.notes || '');
    setModalOpen(true);
  };

  const openPayment = (d: Debt) => {
    setPayingDebt(d);
    const remaining = Math.max(0, d.totalAmount - d.paidAmount);
    setPayAmt(String(d.monthlyInstallment && d.monthlyInstallment < remaining ? d.monthlyInstallment : remaining));
    setPayAcc(data.accounts[0]?.id || '');
    setPayDate(getTodayISO());
    setPayNote('');
    setCreateTx(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(totalAmount);
    if (!name.trim() || !total || total <= 0) return;
    saveDebt({
      id: editing?.id,
      direction,
      name: name.trim(),
      personOrEntity: personOrEntity.trim() || 'Sin especificar',
      totalAmount: total,
      paidAmount: Math.min(total, parseFloat(paidAmount) || 0),
      currency,
      monthlyInstallment: parseFloat(monthlyInstallment) || undefined,
      dueDate: dueDate || undefined,
      notes: notes.trim() || undefined,
      payments: editing?.payments || [],
    });
    setModalOpen(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    const amt = parseFloat(payAmt);
    if (!amt || amt <= 0) return;
    recordDebtPayment(payingDebt.id, amt, payAcc, payDate, payNote.trim() || undefined, createTx);
    setPayingDebt(null);
  };

  const iOweTotal = useMemo(
    () =>
      data.debts
        .filter((d) => d.direction === 'i_owe')
        .reduce(
          (s, d) =>
            s + convertCurrency(Math.max(0, d.totalAmount - d.paidAmount), d.currency, primaryCurrency, data.settings),
          0
        ),
    [data.debts, primaryCurrency, data.settings]
  );

  const owedToMeTotal = useMemo(
    () =>
      data.debts
        .filter((d) => d.direction === 'owed_to_me')
        .reduce(
          (s, d) =>
            s + convertCurrency(Math.max(0, d.totalAmount - d.paidAmount), d.currency, primaryCurrency, data.settings),
          0
        ),
    [data.debts, primaryCurrency, data.settings]
  );

  const list = data.debts.filter((d) => d.direction === tab);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Deudas, Préstamos y Cobros
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lleva el control exacto de cuotas, préstamos bancarios y dinero que te deben
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Nuevo Registro
        </button>
      </div>

      {/* Tabs + Totals */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setTab('i_owe')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            tab === 'i_owe'
              ? 'bg-rose-500/10 border-rose-500/40 ring-1 ring-rose-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-xs font-semibold uppercase text-slate-400">Lo que Debo</p>
          <p className="text-xl sm:text-2xl font-extrabold font-mono-num text-rose-500 mt-1">
            {formatMoney(iOweTotal, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.debts.filter((d) => d.direction === 'i_owe').length} registros
          </p>
        </button>

        <button
          onClick={() => setTab('owed_to_me')}
          className={`p-4 rounded-2xl border text-left transition-all ${
            tab === 'owed_to_me'
              ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-xs font-semibold uppercase text-slate-400">Me Deben (Por Cobrar)</p>
          <p className="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-500 mt-1">
            {formatMoney(owedToMeTotal, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.debts.filter((d) => d.direction === 'owed_to_me').length} registros
          </p>
        </button>
      </div>

      {/* List */}
      {list.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <HandCoins className="w-9 h-9 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {tab === 'i_owe' ? '¡Excelente! No tienes deudas registradas' : 'Nadie te debe dinero registrado'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {list.map((d) => {
            const remaining = Math.max(0, d.totalAmount - d.paidAmount);
            const pct = d.totalAmount > 0 ? Math.round((d.paidAmount / d.totalAmount) * 100) : 100;
            const settled = remaining <= 0.01;
            return (
              <div
                key={d.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white">{d.name}</h4>
                      {settled && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                          SALDADO
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {d.personOrEntity}
                      {d.dueDate ? ` · Límite: ${formatFullDate(d.dueDate)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(d)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${d.name}"?`)) deleteDebt(d.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Progreso ({pct}%)</span>
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      Falta: {formatMoney(remaining, d.currency, privacyMode)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        d.direction === 'i_owe' ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono-num text-slate-400 mt-1">
                    <span>
                      {d.direction === 'i_owe' ? 'Pagado' : 'Cobrado'}:{' '}
                      {formatMoney(d.paidAmount, d.currency, privacyMode)}
                    </span>
                    <span>Total: {formatMoney(d.totalAmount, d.currency, privacyMode)}</span>
                  </div>
                </div>

                {d.notes && (
                  <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-lg">
                    {d.notes}
                  </p>
                )}

                {!settled && (
                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {d.monthlyInstallment
                        ? `Cuota sugerida: ${formatMoney(d.monthlyInstallment, d.currency, privacyMode)}`
                        : ''}
                    </span>
                    <button
                      onClick={() => openPayment(d)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {d.direction === 'i_owe' ? 'Registrar Abono' : 'Registrar Cobro'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Deuda / Préstamo' : 'Registrar Deuda o Préstamo'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDirection('i_owe')}
              className={`py-2 rounded-lg text-xs font-bold ${
                direction === 'i_owe' ? 'bg-rose-500 text-white' : 'text-slate-500'
              }`}
            >
              Yo Debo
            </button>
            <button
              type="button"
              onClick={() => setDirection('owed_to_me')}
              className={`py-2 rounded-lg text-xs font-bold ${
                direction === 'owed_to_me' ? 'bg-emerald-500 text-white' : 'text-slate-500'
              }`}
            >
              Me Deben
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Concepto</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Préstamo Vehicular, Cuotas Laptop..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Banco o Persona</label>
              <input
                type="text"
                required
                value={personOrEntity}
                onChange={(e) => setPersonOrEntity(e.target.value)}
                placeholder="Ej. BCP, Juan Pérez..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Monto Total</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ya Pagado</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cuota mensual (opcional)</label>
              <input
                type="number"
                step="0.01"
                value={monthlyInstallment}
                onChange={(e) => setMonthlyInstallment(e.target.value)}
                placeholder="Ej. 350"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Fecha límite (opcional)</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Notas</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. 12 cuotas sin intereses, detalles..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            {editing ? 'Guardar Cambios' : 'Guardar Registro'}
          </button>
        </form>
      </Modal>

      {/* Record Abono / Cobro Modal */}
      <Modal
        open={!!payingDebt}
        onClose={() => setPayingDebt(null)}
        title={
          payingDebt?.direction === 'i_owe'
            ? `Registrar Abono: ${payingDebt?.name}`
            : `Registrar Cobro: ${payingDebt?.name}`
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Monto</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta</label>
              <select
                value={payAcc}
                onChange={(e) => setPayAcc(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Fecha</label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nota (opcional)</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Ej. Cuota #4, Yape confirmado..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={createTx}
              onChange={(e) => setCreateTx(e.target.checked)}
              className="rounded text-emerald-500"
            />
            Registrar automáticamente en Movimientos y actualizar saldo de cuenta
          </label>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Confirmar
          </button>
        </form>
      </Modal>
    </div>
  );
};
