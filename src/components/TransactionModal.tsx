import React, { useState, useEffect, useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { Modal } from './Modal';
import { CategoryEditor } from './CategoryEditor';
import { expenseChoices } from '../utils/categories';
import { useFinance } from '../context/FinanceContext';
import { IncomeFrequency, Transaction, TransactionType } from '../types';
import { convertCurrency, CURRENCY_META, formatMoney, getTodayISO, roundMoney } from '../utils/format';

/** 'once': solo esta vez · una frecuencia: crea el ingreso fijo · 'src:…': es el cobro de uno que ya existe */
type Repeat = 'once' | IncomeFrequency | `src:${string}`;

const REPEAT_OPTIONS: Array<{ id: Repeat; label: string }> = [
  { id: 'once', label: 'Solo esta vez' },
  { id: 'weekly', label: 'Cada semana' },
  { id: 'biweekly', label: 'Cada quincena' },
  { id: 'monthly', label: 'Cada mes' },
  { id: 'yearly', label: 'Cada año' },
];

/** El sueldo se lleva solo en «Sueldos»: aquí quedan Negocio, Otros Ingresos y las categorías propias. */
const NOT_OFFERED = ['cat_salary', 'cat_bonus', 'cat_freelance', 'cat_invest_inc', 'cat_refund'];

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
  const { data, accounts, addTransaction, updateTransaction, repeatIncome, notify } = useFinance();

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  // Vacío: todavía no eligió, y se usa lo más probable según el tipo de ingreso
  const [repeatPick, setRepeatPick] = useState<Repeat | ''>('');

  const sameKind = data.incomeSources.filter((s) => s.active && s.categoryId === categoryId);
  const [editCats, setEditCats] = useState(false);
  const asksRepeat = type === 'income' && !editingTx?.incomeSourceId;
  const repeat: Repeat =
    repeatPick ||
    (editingTx ? 'once' : sameKind[0] ? `src:${sameKind[0].id}` : 'once');

  const filteredCategories = useMemo(
    () => {
      const kept = data.categories.filter((c) => c.hidden && c.id === editingTx?.categoryId && c.type === type);
      return [...kept, ...(type === 'income' ? data.categories.filter((c) => c.type === 'income' && !c.hidden) : expenseChoices(data))];
    },
    [data, type, editingTx]
  );
  // Un movimiento antiguo conserva su categoría al editarlo
  const offeredCategories = filteredCategories.filter(
    (c) => !NOT_OFFERED.includes(c.id) || c.id === editingTx?.categoryId
  );

  useEffect(() => {
    if (!open) return;
    setRepeatPick('');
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
      const firstAcc = accounts[0]?.id || '';
      const secondAcc = accounts[1]?.id || firstAcc;
      setAccountId(firstAcc);
      setToAccountId(secondAcc);
      const cats = (
        defaultType === 'income' ? data.categories.filter((c) => c.type === 'income' && !c.hidden) : expenseChoices(data)
      ).filter((c) => !NOT_OFFERED.includes(c.id));
      setCategoryId(cats[0]?.id || '');
      setDate(getTodayISO());
      setNotes('');
    }
    // Solo al abrir: si no, editar una categoría borraría lo que se está escribiendo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTx, defaultType]);

  useEffect(() => {
    if (type === 'transfer') return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId((filteredCategories.find((c) => !NOT_OFFERED.includes(c.id)) || filteredCategories[0])?.id || '');
    }
  }, [type, filteredCategories, categoryId]);

  const canTransfer = accounts.length > 1 || editingTx?.type === 'transfer';
  const sourceAcc = accounts.find((a) => a.id === accountId);
  const destAcc = accounts.find((a) => a.id === toAccountId);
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

    const linkRepeat = (txId: string) => {
      if (!asksRepeat || repeat === 'once') return;
      if (repeat.startsWith('src:')) repeatIncome(txId, { sourceId: repeat.slice(4) });
      else repeatIncome(txId, { frequency: repeat as IncomeFrequency });
    };

    if (editingTx) {
      updateTransaction({ ...editingTx, ...payload });
      linkRepeat(editingTx.id);
    } else {
      linkRepeat(addTransaction(payload).id);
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
    <>
    <Modal
      open={open}
      onClose={onClose}
      title={editingTx ? 'Editar Movimiento' : 'Nuevo Movimiento'}
      subtitle="Se actualiza automáticamente en PC, tablet y celular"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type switcher */}
        <div
          className={`grid ${canTransfer ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 p-1 rounded-full`}
          style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
        >
          {[
            { id: 'expense' as const, label: 'Gasto', icon: ArrowUpRight },
            { id: 'income' as const, label: 'Ingreso', icon: ArrowDownLeft },
            { id: 'transfer' as const, label: 'Transferir', icon: ArrowLeftRight },
          ].filter((tab) => tab.id !== 'transfer' || canTransfer).map((tab) => {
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
          {accounts.length > 1 && (
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                {type === 'income' ? 'Cuenta donde ingresa' : 'Cuenta de origen'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="rb-input text-sm"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.icon} {acc.name} · {formatMoney(acc.balance, acc.currency, data.settings.privacyMode)}
                  </option>
                ))}
              </select>
            </div>
          )}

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
              {accounts.map((acc) => (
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
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--ink2)' }}>
                {type === 'income' ? '¿Qué ingreso es?' : 'Categoría'}
              </span>
              {type === 'expense' && (
                <button type="button" onClick={() => setEditCats(true)} className="text-xs font-semibold min-h-8 px-1" style={{ color: 'var(--hanko-hi)' }}>
                  Editar categorías
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto rb-scroll pr-1">
              {offeredCategories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(cat.id);
                      setRepeatPick('');
                    }}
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
            {type === 'income' && !editingTx && (
              <p className="text-xs mt-2" style={{ color: 'var(--ink3)' }}>
                ¿Es tu sueldo? Se registra en «Sueldos».
              </p>
            )}
          </div>
        )}

        {asksRepeat && (
          <div role="group" aria-label="¿Se repite?">
            <p className="text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>
              ¿Se repite?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                ...sameKind.map((s) => ({ id: `src:${s.id}` as Repeat, label: `Es mi «${s.name}» de siempre` })),
                ...REPEAT_OPTIONS,
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setRepeatPick(o.id)}
                  aria-pressed={repeat === o.id}
                  className="px-3.5 min-h-[40px] rounded-full text-xs font-semibold text-left"
                  style={
                    repeat === o.id
                      ? { background: 'var(--ok)', border: '1px solid var(--ok)', color: '#121311' }
                      : { background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }
                  }
                >
                  {o.label}
                </button>
              ))}
            </div>
            {repeat !== 'once' && !repeat.startsWith('src:') && (
              <p className="text-xs mt-2" style={{ color: 'var(--ink3)' }}>
                También se guarda en «Sueldos» para la próxima vez.
              </p>
            )}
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
                  ? 'Ej. Venta, trabajo extra...'
                  : type === 'expense'
                    ? 'Ej. Supermercado, Luz, Almuerzo...'
                    : 'Ej. Pago de tarjeta'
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
    {open && editCats && <CategoryEditor onClose={() => setEditCats(false)} />}
    </>
  );
};
