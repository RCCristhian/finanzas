import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Scale, CreditCard } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Account, AccountType, Currency } from '../types';
import { convertCurrency, formatMoney, getTodayISO } from '../utils/format';

const ACC_TYPE_LABELS: Record<AccountType, { label: string; icon: string; color: string }> = {
  cash: { label: 'Efectivo', icon: '💵', color: '#7FD1A8' },
  bank: { label: 'Cuenta Bancaria', icon: '🏦', color: '#9DB8F0' },
  wallet: { label: 'Billetera Digital (Yape/Plin)', icon: '📱', color: '#C49BDF' },
  savings: { label: 'Cuenta de Ahorros', icon: '💎', color: '#72C2C2' },
  investment: { label: 'Inversiones / Fondos', icon: '📈', color: '#F0B866' },
  credit_card: { label: 'Tarjeta de Crédito', icon: '💳', color: '#E0354F' },
};

export const AccountsView: React.FC = () => {
  const { data, saveAccount, deleteAccount, reconcileAccount, addTransaction, notify } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [reconciling, setReconciling] = useState<Account | null>(null);
  const [exactBalance, setExactBalance] = useState('');
  const [payingCard, setPayingCard] = useState<Account | null>(null);
  const [payCardAmt, setPayCardAmt] = useState('');
  const [payFromAccId, setPayFromAccId] = useState('');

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Bancos, efectivo, Yape/Plin, ahorros en dólares y líneas de crédito
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nueva Cuenta / Tarjeta
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Liquidez Neta</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {formatMoney(totalAssets - totalCardsDebt, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-white/75 mt-1">Disponible menos tarjetas</p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Dinero Disponible Total
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--ok)' }}>
            {formatMoney(totalAssets, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Convertido a {primaryCurrency}
          </p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Deuda en Tarjetas
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--bad)' }}>
            {formatMoney(totalCardsDebt, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Consumo acumulado por pagar
          </p>
        </div>
      </div>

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
            <div key={acc.id} className="rb-box p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0"
                    style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
                  >
                    {acc.icon}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold truncate" style={{ color: 'var(--ink)' }}>
                      {acc.name}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                      {ACC_TYPE_LABELS[acc.type].label} · {acc.currency}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(acc)}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                    style={{ color: 'var(--ink3)' }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {data.accounts.length > 1 && (
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar la cuenta "${acc.name}"?`)) deleteAccount(acc.id);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--bad)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
                  {isCard ? 'Deuda actual' : 'Saldo actual'}
                </p>
                <p
                  className="font-num text-2xl font-extrabold mt-0.5"
                  style={{ color: isCard && acc.balance > 0 ? 'var(--bad)' : 'var(--ink)' }}
                >
                  {formatMoney(acc.balance, acc.currency, privacyMode)}
                </p>
                {converted !== null && (
                  <p className="font-num text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                    ≈ {formatMoney(converted, primaryCurrency, privacyMode)}
                  </p>
                )}

                {isCard && acc.creditLimit && (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span style={{ color: 'var(--ink3)' }}>Uso de línea ({utilization}%)</span>
                      <span className="font-num font-semibold" style={{ color: 'var(--ink2)' }}>
                        Disp: {formatMoney(Math.max(0, acc.creditLimit - acc.balance), acc.currency, privacyMode)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${utilization}%`,
                          background: utilization > 75 ? 'var(--hanko-hi)' : utilization > 40 ? 'var(--warn)' : 'var(--ok)',
                        }}
                      />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                      Cierre: día {acc.closingDay || '-'} · Pago: día {acc.dueDay || '-'}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
                <button
                  onClick={() => {
                    setReconciling(acc);
                    setExactBalance(String(acc.balance));
                  }}
                  className="rb-btn-ghost flex-1 h-9 text-xs"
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
                    className="rb-btn flex-1 h-9 text-xs"
                  >
                    <CreditCard className="w-3.5 h-3.5" /> Pagar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Account Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Cuenta' : 'Nueva Cuenta o Tarjeta'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Nombre de la cuenta
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. BCP Sueldo, Yape, Interbank USD, Visa..."
              className="rb-input text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Tipo
              </label>
              <select value={type} onChange={(e) => setType(e.target.value as AccountType)} className="rb-input text-sm">
                {Object.entries(ACC_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.icon} {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Moneda
              </label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="rb-input text-sm">
                <option value="PEN">Soles (PEN)</option>
                <option value="USD">Dólares (USD)</option>
                <option value="COP">Pesos (COP)</option>
                <option value="MXN">Pesos (MXN)</option>
                <option value="EUR">Euros (EUR)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              {type === 'credit_card' ? 'Deuda actual de la tarjeta' : 'Saldo actual'}
            </label>
            <input type="number" step="0.01" value={balance} onChange={(e) => setBalance(e.target.value)} className="rb-input font-num font-bold text-sm" />
          </div>
          {type === 'credit_card' && (
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl" style={{ background: 'var(--bad-bg)', border: '1px solid var(--line)' }}>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Línea total</label>
                <input type="number" step="0.01" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="rb-input py-2 text-xs font-num" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Día cierre</label>
                <input type="number" min="1" max="31" value={closingDay} onChange={(e) => setClosingDay(e.target.value)} className="rb-input py-2 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Día pago</label>
                <input type="number" min="1" max="31" value={dueDay} onChange={(e) => setDueDay(e.target.value)} className="rb-input py-2 text-xs" />
              </div>
            </div>
          )}
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink2)' }}>
            <input type="checkbox" checked={includeInNetWorth} onChange={(e) => setIncludeInNetWorth(e.target.checked)} style={{ accentColor: 'var(--hanko)' }} />
            Incluir en Patrimonio Neto
          </label>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            {editing ? 'Guardar Cambios' : 'Crear Cuenta'}
          </button>
        </form>
      </Modal>

      {/* Reconcile Modal */}
      <Modal
        open={!!reconciling}
        onClose={() => setReconciling(null)}
        title={`Cuadrar saldo: ${reconciling?.name || ''}`}
        subtitle="Ajusta el monto exacto que ves en tu banco o billetera"
      >
        <form onSubmit={handleReconcile} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              {reconciling?.type === 'credit_card' ? `Deuda real (${reconciling.currency})` : `Saldo real (${reconciling?.currency})`}
            </label>
            <input type="number" step="0.01" required value={exactBalance} onChange={(e) => setExactBalance(e.target.value)} className="rb-input font-num text-xl font-extrabold py-3" />
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Actualizar Saldo Exacto
          </button>
        </form>
      </Modal>

      {/* Pay Card Modal */}
      <Modal
        open={!!payingCard}
        onClose={() => setPayingCard(null)}
        title={`Pagar tarjeta: ${payingCard?.name || ''}`}
        subtitle="Descuenta de tu cuenta bancaria y reduce tu deuda"
      >
        <form onSubmit={handlePayCard} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Cuenta desde donde pagas
            </label>
            <select value={payFromAccId} onChange={(e) => setPayFromAccId(e.target.value)} className="rb-input text-sm">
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
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Monto a pagar
            </label>
            <input type="number" step="0.01" min="0.01" required value={payCardAmt} onChange={(e) => setPayCardAmt(e.target.value)} className="rb-input font-num text-xl font-extrabold py-3" />
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Registrar Pago de Tarjeta
          </button>
        </form>
      </Modal>
    </div>
  );
};
