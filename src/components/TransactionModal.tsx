import React, { useState, useEffect, useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { Modal } from './Modal';
import { useFinance } from '../context/FinanceContext';
import { Transaction, TransactionType } from '../types';
import { convertCurrency, CURRENCY_META, formatMoney, getTodayISO, roundMoney } from '../utils/format';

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
      notify('Selecciona una cuenta destino diferente', 'error');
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
          ? 'Ingreso registrado y sincronizado en vivo'
          : type === 'expense'
            ? 'Gasto registrado y sincronizado en vivo'
            : 'Transferencia registrada y sincronizada'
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
      subtitle="Se actualiza automáticamente en PC, tablet y celular"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type switcher */}
        <div
          className="grid grid-cols-3 gap-1.5 p-1 rounded-full"
          style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
        >
          {[
            { id: 'expense' as const, label: 'Gasto', icon: ArrowUpRight },
            { id: 'income' as const, label: 'Ingreso', icon: ArrowDownLeft },
            { id: 'transfer' as const, label: 'Transferir', icon: ArrowLeftRight },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = type === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setType(tab.id)}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all"
                style={
                  selected
                    ? {
                        background:
                          tab.id === 'income'
                            ? 'var(--ok)'
                            : tab.id === 'transfer'
                              ? 'var(--blue)'
                              : 'var(--hanko)',
                        color: tab.id === 'expense' ? '#FFFFFF' : '#121311',
                      }
                    : { color: 'var(--ink2)' }
                }
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Amount */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--ink3)' }}>
            Monto ({sourceAcc?.currency || data.settings.primaryCurrency})
          </label>
          <div className="relative">
            <span
              className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold"
              style={{ color: 'var(--ink3)' }}
            >
              {currencySym}
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="rb-input font-num pl-12 py-3.5 text-2xl font-extrabold"
            />
          </div>
          {/* Quick-add amount chips for mobile speed */}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {[10, 20, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  const cur = parseFloat(amount) || 0;
                  setAmount(String(roundMoney(cur + v)));
                }}
                className="px-3 py-1.5 rounded-full text-xs font-bold font-num transition-colors hover:bg-white/10"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
              >
                +{v}
              </button>
            ))}
            {amount && (
              <button
                type="button"
                onClick={() => setAmount('')}
                className="px-3 py-1.5 rounded-full text-xs font-semibold"
                style={{ color: 'var(--ink3)' }}
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* Accounts */}
        <div className={`grid ${type === 'transfer' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-3`}>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              {type === 'income' ? 'Cuenta donde ingresa' : 'Cuenta de origen'}
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="rb-input text-sm"
            >
              {data.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.icon} {acc.name} · {formatMoney(acc.balance, acc.currency, data.settings.privacyMode)}
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' && (
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Cuenta destino (o tarjeta a pagar)
              </label>
              <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="rb-input text-sm"
            >
              {data.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.icon} {acc.name} · {formatMoney(acc.balance, acc.currency, data.settings.privacyMode)}
                </option>
              ))}
            </select>
            </div>
          )}
        </div>

        {isCrossCurrency && destAcc && (
          <div className="p-3 rounded-2xl" style={{ background: 'var(--blue-bg)', border: '1px solid var(--line)' }}>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--blue)' }}>
              Monto exacto que llega en {destAcc.currency} ({CURRENCY_META[destAcc.currency].symbol})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={toAmount}
              onChange={(e) => setToAmount(e.target.value)}
              className="rb-input font-num text-sm font-bold"
            />
          </div>
        )}

        {/* Categories */}
        {type !== 'transfer' && (
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>
              Categoría
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto rb-scroll pr-1">
              {filteredCategories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium transition-all"
                    style={
                      active
                        ? {
                            background: 'rgba(181, 18, 44, 0.22)',
                            border: '1px solid var(--hanko-hi)',
                            color: 'var(--ink)',
                          }
                        : {
                            background: 'var(--glass2)',
                            border: '1px solid var(--line)',
                            color: 'var(--ink2)',
                          }
                    }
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
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Descripción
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
              className="rb-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Fecha
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rb-input text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
            Notas (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalle, comprobante, lugar..."
            className="rb-input text-sm"
          />
        </div>

        <div className="flex gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="rb-btn-ghost flex-1 h-11">
            Cancelar
          </button>
          <button type="submit" className="rb-btn flex-[2] h-11 text-sm">
            {editingTx ? 'Guardar Cambios' : 'Registrar Movimiento'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
