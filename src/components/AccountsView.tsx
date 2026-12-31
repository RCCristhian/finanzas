import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Scale, CreditCard } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Account, AccountType, Currency } from '../types';
import { convertCurrency, formatMoney, getTodayISO } from '../utils/format';

const ACC_TYPE_LABELS: Record<AccountType, { label: string; icon: string; color: string }> = {
  cash: { label: 'Efectivo', icon: '💵', color: '#10b981' },
  bank: { label: 'Cuenta Bancaria', icon: '🏦', color: '#3b82f6' },
  wallet: { label: 'Billetera Digital (Yape/Plin)', icon: '📱', color: '#8b5cf6' },
  savings: { label: 'Cuenta de Ahorros', icon: '💎', color: '#06b6d4' },
  investment: { label: 'Inversiones / Fondos', icon: '📈', color: '#22c55e' },
  credit_card: { label: 'Tarjeta de Crédito', icon: '💳', color: '#f43f5e' },
};

export const AccountsView: React.FC = () => {
  const { data, saveAccount, deleteAccount, reconcileAccount, addTransaction, notify } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);

  // Reconcile modal
  const [reconciling, setReconciling] = useState<Account | null>(null);
  const [exactBalance, setExactBalance] = useState('');

  // Pay credit card modal
  const [payingCard, setPayingCard] = useState<Account | null>(null);
  const [payCardAmt, setPayCardAmt] = useState('');
  const [payFromAccId, setPayFromAccId] = useState('');

  // Form
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [balance, setBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');
  const [closingDay, setClosingDay] = useState('18');
  const [dueDay, setDueDay] = useState('5');
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);

  const openNew = () => {
    setEditing(null);
    setName('');
    setType('bank');
    setCurrency(primaryCurrency);
    setBalance('0');
    setCreditLimit('');
    setClosingDay('18');
    setDueDay('5');
    setIncludeInNetWorth(true);
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setCurrency(acc.currency);
    setBalance(String(acc.balance));
    setCreditLimit(acc.creditLimit ? String(acc.creditLimit) : '');
    setClosingDay(acc.closingDay ? String(acc.closingDay) : '18');
    setDueDay(acc.dueDay ? String(acc.dueDay) : '5');
    setIncludeInNetWorth(acc.includeInNetWorth);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const meta = ACC_TYPE_LABELS[type];
    saveAccount({
      id: editing?.id,
      name: name.trim(),
      type,
      currency,
      balance: parseFloat(balance) || 0,
      creditLimit: type === 'credit_card' ? parseFloat(creditLimit) || undefined : undefined,
      closingDay: type === 'credit_card' ? parseInt(closingDay, 10) || undefined : undefined,
      dueDay: type === 'credit_card' ? parseInt(dueDay, 10) || undefined : undefined,
      color: editing?.color || meta.color,
      icon: editing?.icon || meta.icon,
      includeInNetWorth,
    });
    setModalOpen(false);
  };

  const handleReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconciling) return;
    const num = parseFloat(exactBalance);
    if (isNaN(num)) return;
    reconcileAccount(reconciling.id, num);
    setReconciling(null);
  };

  const handlePayCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCard || !payFromAccId) return;
    const num = parseFloat(payCardAmt);
    if (!num || num <= 0) return;
    const fromAcc = data.accounts.find((a) => a.id === payFromAccId);
    const toAmt =
      fromAcc && fromAcc.currency !== payingCard.currency
        ? convertCurrency(num, fromAcc.currency, payingCard.currency, data.settings)
        : undefined;

    addTransaction({
      type: 'transfer',
      amount: num,
      currency: fromAcc?.currency || payingCard.currency,
      toAmount: toAmt,
      categoryId: '',
      accountId: payFromAccId,
      toAccountId: payingCard.id,
      description: `Pago tarjeta: ${payingCard.name}`,
      date: getTodayISO(),
    });
    notify('Pago de tarjeta registrado');
    setPayingCard(null);
  };

  const totalAssets = data.accounts
    .filter((a) => a.type !== 'credit_card' && a.includeInNetWorth)
    .reduce((s, a) => s + convertCurrency(a.balance, a.currency, primaryCurrency, data.settings), 0);

  const totalCardsDebt = data.accounts
    .filter((a) => a.type === 'credit_card' && a.includeInNetWorth)
    .reduce((s, a) => s + convertCurrency(a.balance, a.currency, primaryCurrency, data.settings), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Cuentas, Billeteras y Tarjetas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Control exacto de tu dinero en bancos, Yape/Plin, efectivo, dólares y líneas de crédito
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Nueva Cuenta / Tarjeta
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Dinero Disponible Total</p>
          <p className="text-2xl font-extrabold font-mono-num text-emerald-500 mt-1">
            {formatMoney(totalAssets, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Convertido a {primaryCurrency}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Deuda en Tarjetas</p>
          <p className="text-2xl font-extrabold font-mono-num text-rose-500 mt-1">
            {formatMoney(totalCardsDebt, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Consumo acumulado por pagar</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Liquidez Neta</p>
          <p className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatMoney(totalAssets - totalCardsDebt, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Disponible menos tarjetas</p>
        </div>
      </div>

      {/* Accounts grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.accounts.map((acc) => {
          const isCard = acc.type === 'credit_card';
          const utilization =
            isCard && acc.creditLimit && acc.creditLimit > 0
              ? Math.min(100, Math.round((acc.balance / acc.creditLimit) * 100))
              : 0;
          const converted =
            acc.currency !== primaryCurrency
              ? convertCurrency(acc.balance, acc.currency, primaryCurrency, data.settings)
              : null;

          return (
            <div
              key={acc.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0"
                    style={{ backgroundColor: `${acc.color}20` }}
                  >
                    {acc.icon}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 dark:text-white truncate">{acc.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ACC_TYPE_LABELS[acc.type].label} · {acc.currency}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(acc)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {data.accounts.length > 1 && (
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar la cuenta "${acc.name}"?`)) {
                          deleteAccount(acc.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isCard ? 'Deuda actual' : 'Saldo actual'}
                </p>
                <p
                  className={`text-2xl font-extrabold font-mono-num mt-0.5 ${
                    isCard && acc.balance > 0
                      ? 'text-rose-500'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatMoney(acc.balance, acc.currency, privacyMode)}
                </p>
                {converted !== null && (
                  <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                    ≈ {formatMoney(converted, primaryCurrency, privacyMode)}
                  </p>
                )}

                {isCard && acc.creditLimit && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Uso de línea ({utilization}%)</span>
                      <span className="font-mono-num text-slate-600 dark:text-slate-300">
                        Disp: {formatMoney(Math.max(0, acc.creditLimit - acc.balance), acc.currency, privacyMode)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          utilization > 75 ? 'bg-rose-500' : utilization > 40 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${utilization}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Cierre: día {acc.closingDay || '-'} · Último día de pago: día {acc.dueDay || '-'}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setReconciling(acc);
                    setExactBalance(String(acc.balance));
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Scale className="w-3.5 h-3.5" /> Cuadrar Saldo
                </button>
                {isCard && acc.balance > 0 && (
                  <button
                    onClick={() => {
                      setPayingCard(acc);
                      setPayCardAmt(String(acc.balance));
                      const source = data.accounts.find((a) => a.type !== 'credit_card');
                      setPayFromAccId(source?.id || '');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                  >
                    <CreditCard className="w-3.5 h-3.5" /> Pagar Tarjeta
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Account Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Cuenta' : 'Nueva Cuenta o Tarjeta'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Nombre de la cuenta</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. BCP Sueldo, Yape, Interbank USD, Visa CMR..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {Object.entries(ACC_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.icon} {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Moneda</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                <option value="PEN">Soles (PEN)</option>
                <option value="USD">Dólares (USD)</option>
                <option value="COP">Pesos (COP)</option>
                <option value="MXN">Pesos (MXN)</option>
                <option value="EUR">Euros (EUR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              {type === 'credit_card' ? 'Deuda actual de la tarjeta' : 'Saldo inicial / actual'}
            </label>
            <input
              type="number"
              step="0.01"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num font-bold"
            />
          </div>

          {type === 'credit_card' && (
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Línea total</label>
                <input
                  type="number"
                  step="0.01"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  placeholder="5000"
                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Día cierre</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={closingDay}
                  onChange={(e) => setClosingDay(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Día pago</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeInNetWorth}
              onChange={(e) => setIncludeInNetWorth(e.target.checked)}
              className="rounded border-slate-300 text-emerald-500 focus:ring-emerald-500"
            />
            Incluir en el cálculo de Patrimonio Neto
          </label>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            {editing ? 'Guardar Cambios' : 'Crear Cuenta'}
          </button>
        </form>
      </Modal>

      {/* Reconcile Modal */}
      <Modal
        open={!!reconciling}
        onClose={() => setReconciling(null)}
        title={`Cuadrar saldo: ${reconciling?.name || ''}`}
        subtitle="Ajusta el saldo exacto que ves en tu banco o billetera sin alterar tus gráficos"
      >
        <form onSubmit={handleReconcile} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">
              {reconciling?.type === 'credit_card'
                ? `Deuda real actual (${reconciling.currency})`
                : `Saldo real actual (${reconciling?.currency})`}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={exactBalance}
              onChange={(e) => setExactBalance(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Actualizar Saldo Exacto
          </button>
        </form>
      </Modal>

      {/* Pay Credit Card Modal */}
      <Modal
        open={!!payingCard}
        onClose={() => setPayingCard(null)}
        title={`Pagar tarjeta: ${payingCard?.name || ''}`}
        subtitle="Descuenta de tu cuenta bancaria y reduce tu deuda en la tarjeta"
      >
        <form onSubmit={handlePayCard} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Cuenta desde donde pagas</label>
            <select
              value={payFromAccId}
              onChange={(e) => setPayFromAccId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            >
              {data.accounts
                .filter((a) => a.type !== 'credit_card')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({formatMoney(a.balance, a.currency, privacyMode)})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Monto a pagar</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={payCardAmt}
              onChange={(e) => setPayCardAmt(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Registrar Pago de Tarjeta
          </button>
        </form>
      </Modal>
    </div>
  );
};
