import React, { useState, useEffect, useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { Modal } from './Modal';
import { useFinance } from '../context/FinanceContext';
import { Transaction, TransactionType } from '../types';
import { convertCurrency, CURRENCY_META, getTodayISO, roundMoney } from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editingTx?: Transaction | null;
  defaultType?: TransactionType;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  onClose,
  editingTx,
  defaultType = 'expense',
}) => {
  const { data, addTransaction, updateTransaction, notify } = useFinance();

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');

  const filteredCategories = useMemo(
    () => data.categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [data.categories, type]
  );

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setAmount(String(editingTx.amount));
      setToAmount(editingTx.toAmount ? String(editingTx.toAmount) : '');
      setDescription(editingTx.description);
      setCategoryId(editingTx.categoryId);
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId || '');
      setDate(editingTx.date);
      setNotes(editingTx.notes || '');
    } else {
      setType(defaultType);
      setAmount('');
      setToAmount('');
      setDescription('');
      const firstAcc = data.accounts[0]?.id || '';
      const secondAcc = data.accounts[1]?.id || firstAcc;
      setAccountId(firstAcc);
      setToAccountId(secondAcc);
      const cats = data.categories.filter((c) => c.type === (defaultType === 'income' ? 'income' : 'expense'));
      setCategoryId(cats[0]?.id || '');
      setDate(getTodayISO());
      setNotes('');
    }
  }, [open, editingTx, defaultType, data.accounts, data.categories]);

  // Keep category synced when switching between expense & income
  useEffect(() => {
    if (type === 'transfer') return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id || '');
    }
  }, [type, filteredCategories, categoryId]);

  const sourceAcc = data.accounts.find((a) => a.id === accountId);
  const destAcc = data.accounts.find((a) => a.id === toAccountId);
  const isCrossCurrency =
    type === 'transfer' && sourceAcc && destAcc && sourceAcc.currency !== destAcc.currency;

  useEffect(() => {
    if (isCrossCurrency && sourceAcc && destAcc && amount) {
      const num = parseFloat(amount);
      if (!isNaN(num) && num > 0 && !editingTx) {
        setToAmount(String(convertCurrency(num, sourceAcc.currency, destAcc.currency, data.settings)));
      }
    }
  }, [amount, isCrossCurrency, sourceAcc, destAcc, data.settings, editingTx]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = roundMoney(parseFloat(amount));
    if (!numAmount || numAmount <= 0) {
      notify('Ingresa un monto válido mayor a 0', 'error');
      return;
    }
    if (!accountId) {
      notify('Selecciona una cuenta', 'error');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      notify('Selecciona una cuenta destino diferente a la de origen', 'error');
      return;
    }

    const currency = sourceAcc?.currency || data.settings.primaryCurrency;
    const finalDesc =
      description.trim() ||
      (type === 'transfer'
        ? `Transferencia ${sourceAcc?.name || ''} → ${destAcc?.name || ''}`
        : data.categories.find((c) => c.id === categoryId)?.name || 'Movimiento');

    const payload = {
      type,
      amount: numAmount,
      currency,
      toAmount: isCrossCurrency ? roundMoney(parseFloat(toAmount) || numAmount) : undefined,
      categoryId: type === 'transfer' ? '' : categoryId,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      description: finalDesc,
      date,
      notes: notes.trim() || undefined,
    };

    if (editingTx) {
      updateTransaction({ ...editingTx, ...payload });
    } else {
      addTransaction(payload);
      notify(
        type === 'income'
          ? 'Ingreso registrado'
          : type === 'expense'
            ? 'Gasto registrado'
            : 'Transferencia registrada'
      );
    }
    onClose();
  };

  const currencySym = CURRENCY_META[sourceAcc?.currency || data.settings.primaryCurrency].symbol;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTx ? 'Editar Movimiento' : 'Nuevo Movimiento'}
      subtitle="Registra gastos, ingresos o transferencias entre cuentas"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type switcher */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80">
          {[
            { id: 'expense' as const, label: 'Gasto', icon: ArrowUpRight, active: 'bg-rose-500 text-white shadow-sm' },
            { id: 'income' as const, label: 'Ingreso', icon: ArrowDownLeft, active: 'bg-emerald-500 text-white shadow-sm' },
            { id: 'transfer' as const, label: 'Transferir', icon: ArrowLeftRight, active: 'bg-sky-500 text-white shadow-sm' },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = type === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setType(tab.id)}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  selected
                    ? tab.active
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Amount */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Monto ({sourceAcc?.currency || data.settings.primaryCurrency})
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-slate-400">
              {currencySym}
            </span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full pl-12 pr-4 py-3.5 text-2xl font-bold font-mono-num rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Accounts */}
        <div className={`grid ${type === 'transfer' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-3`}>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {type === 'income' ? 'Cuenta donde ingresa' : 'Cuenta de origen'}
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {data.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.icon} {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Cuenta destino (o tarjeta a pagar)
              </label>
              <select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {data.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.icon} {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Cross currency destination amount */}
        {isCrossCurrency && destAcc && (
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20">
            <label className="block text-xs font-semibold text-sky-600 dark:text-sky-300 mb-1">
              Monto exacto que llega en {destAcc.currency} ({CURRENCY_META[destAcc.currency].symbol})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={toAmount}
              onChange={(e) => setToAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-sky-500/30 text-sm font-mono-num font-semibold"
            />
          </div>
        )}

        {/* Category (for income / expense) */}
        {type !== 'transfer' && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Categoría
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-medium transition-all ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="text-base leading-none">{cat.icon}</span>
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Description & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Descripción / Concepto
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === 'income'
                  ? 'Ej. Sueldo quincena, Bono...'
                  : type === 'expense'
                    ? 'Ej. Supermercado, Luz, Almuerzo...'
                    : 'Ej. Pago tarjeta o recarga Yape'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Fecha
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Notas (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalle, comprobante, lugar..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Submit */}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="flex-[2] py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.99]"
          >
            {editingTx ? 'Guardar Cambios' : 'Registrar Movimiento'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
