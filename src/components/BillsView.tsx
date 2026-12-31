import React, { useState, useMemo } from 'react';
import { Plus, CheckCircle2, CalendarClock, Repeat, Pencil, Trash2, RotateCcw } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Bill, BillFrequency, Currency } from '../types';
import { convertCurrency, daysUntil, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

const FREQ_LABELS: Record<BillFrequency, string> = {
  once: 'Pago único',
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  bimonthly: 'Bimestral',
  yearly: 'Anual',
};

const QUICK_BILL_PRESETS: Array<{ label: string; icon: string; categoryId: string; currency: Currency }> = [
  { label: 'Netflix', icon: '🎬', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'HBO / Max', icon: '🟣', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Spotify', icon: '🎵', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Disney+', icon: '✨', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Amazon Prime', icon: '📦', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'YouTube Premium', icon: '▶️', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Alquiler', icon: '🏠', categoryId: 'cat_housing', currency: 'PEN' },
  { label: 'Luz', icon: '⚡', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Agua', icon: '💧', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Internet', icon: '🌐', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Celular', icon: '📱', categoryId: 'cat_telecom', currency: 'PEN' },
  { label: 'Gimnasio', icon: '💪', categoryId: 'cat_personal', currency: 'PEN' },
];

const toMonthlyEquivalent = (amount: number, frequency: BillFrequency): number => {
  if (frequency === 'weekly') return (amount * 52) / 12;
  if (frequency === 'biweekly') return (amount * 24) / 12;
  if (frequency === 'monthly') return amount;
  if (frequency === 'bimonthly') return amount / 2;
  if (frequency === 'yearly') return amount / 12;
  return 0;
};

type BillTabFilter = 'all' | 'subscriptions' | 'fixed' | 'once';

export const BillsView: React.FC = () => {
  const { data, saveBill, deleteBill, payBill, unmarkBillPaid } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [billFilter, setBillFilter] = useState<BillTabFilter>('all');
  const [editing, setEditing] = useState<Bill | null>(null);
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [categoryId, setCategoryId] = useState('cat_utilities');
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [notes, setNotes] = useState('');

  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense'),
    [data.categories]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setCurrency(primaryCurrency);
    setCategoryId(expenseCategories[0]?.id || 'cat_utilities');
    setAccountId(data.accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setFrequency('monthly');
    setNotes('');
    setModalOpen(true);
  };

  const openNewPreset = (p: (typeof QUICK_BILL_PRESETS)[number]) => {
    setEditing(null);
    setName(p.label);
    setAmount('');
    setCurrency(p.currency);
    setCategoryId(p.categoryId);
    setAccountId(data.accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setFrequency('monthly');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (bill: Bill) => {
    setEditing(bill);
    setName(bill.name);
    setAmount(String(bill.amount));
    setCurrency(bill.currency);
    setCategoryId(bill.categoryId);
    setAccountId(bill.accountId);
    setDueDate(bill.dueDate);
    setFrequency(bill.frequency);
    setNotes(bill.notes || '');
    setModalOpen(true);
  };

  const openPayDialog = (bill: Bill) => {
    setPayingBill(bill);
    setPayAmount(String(bill.amount));
    setPayAccountId(bill.accountId || data.accounts[0]?.id || '');
    setPayDate(getTodayISO());
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!name.trim() || !num || num <= 0) return;
    saveBill({
      id: editing?.id,
      name: name.trim(),
      amount: num,
      currency,
      categoryId,
      accountId,
      dueDate,
      frequency,
      status: editing?.status || 'pending',
      notes: notes.trim() || undefined,
      paidHistory: editing?.paidHistory || [],
    });
    setModalOpen(false);
  };

  const handleConfirmPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    const num = parseFloat(payAmount);
    if (!num || num <= 0) return;
    payBill(payingBill.id, num, payAccountId, payDate);
    setPayingBill(null);
  };

  const pendingBills = useMemo(
    () => data.bills.filter((b) => b.status === 'pending').sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [data.bills]
  );

  const filteredPending = useMemo(() => {
    return pendingBills.filter((b) => {
      if (billFilter === 'all') return true;
      if (billFilter === 'subscriptions') return b.categoryId === 'cat_subscriptions';
      if (billFilter === 'once') return b.frequency === 'once';
      return b.frequency !== 'once' && b.categoryId !== 'cat_subscriptions';
    });
  }, [pendingBills, billFilter]);

  const {
    monthlyRecurringTotal,
    monthlySubscriptionsTotal,
    monthlyServicesTotal,
    annualRecurringCost,
    filteredMonthlyTotal,
    subscriptionsCount,
  } = useMemo(() => {
    let allMonthly = 0;
    let subsMonthly = 0;
    let servicesMonthly = 0;
    let subsCount = 0;
    let filteredMonthly = 0;

    pendingBills.forEach((b) => {
      const base = convertCurrency(b.amount, b.currency, primaryCurrency, data.settings);
      const mEq = toMonthlyEquivalent(base, b.frequency);
      allMonthly += mEq;
      if (b.categoryId === 'cat_subscriptions') {
        subsMonthly += mEq;
        subsCount += 1;
      } else if (b.frequency !== 'once') {
        servicesMonthly += mEq;
      }
    });

    filteredPending.forEach((b) => {
      const base = convertCurrency(b.amount, b.currency, primaryCurrency, data.settings);
      filteredMonthly += toMonthlyEquivalent(base, b.frequency);
    });

    return {
      monthlyRecurringTotal: Math.round(allMonthly * 100) / 100,
      monthlySubscriptionsTotal: Math.round(subsMonthly * 100) / 100,
      monthlyServicesTotal: Math.round(servicesMonthly * 100) / 100,
      annualRecurringCost: Math.round(allMonthly * 12 * 100) / 100,
      filteredMonthlyTotal: Math.round(filteredMonthly * 100) / 100,
      subscriptionsCount: subsCount,
    };
  }, [pendingBills, filteredPending, primaryCurrency, data.settings]);

  const paidOnceBills = useMemo(
    () => data.bills.filter((b) => b.status === 'paid').sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [data.bills]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
            Gastos Fijos y Suscripciones
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--ink3)' }}>
            Administra, edita y calcula tu gasto mensual estimado en suscripciones, recibos y pagos recurrentes
          </p>
        </div>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nuevo Gasto Recurrente
        </button>
      </div>

      {/* KPIs — Accurate Monthly Prorated Recurring & Subscriptions Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Gasto Mensual Recurrente (Est.)</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {formatMoney(monthlyRecurringTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold text-white/75">/mes</span>
          </p>
          <p className="text-xs text-white/75 mt-1">
            {pendingBills.filter((b) => b.frequency !== 'once').length} recurrentes activos
          </p>
        </div>
        <div className="rb-card rb-accent-violet">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Solo Suscripciones (Est.)
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: '#C49BDF' }}>
            {formatMoney(monthlySubscriptionsTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold opacity-75">/mes</span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            {subscriptionsCount} suscripción{subscriptionsCount === 1 ? '' : 'es'} · {formatMoney(monthlySubscriptionsTotal * 12, primaryCurrency, privacyMode)}/año
          </p>
        </div>
        <div className="rb-card rb-accent-warn">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Servicios y Fijos (Est.)
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--warn)' }}>
            {formatMoney(monthlyServicesTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold opacity-75">/mes</span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Alquiler, luz, agua, internet...
          </p>
        </div>
        <div className="rb-card rb-accent-blue">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Proyección Anual Total
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--blue)' }}>
            {formatMoney(annualRecurringCost, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            {pendingBills.filter((b) => daysUntil(b.dueDate) <= 3).length} urgente(s) en ≤3 días
          </p>
        </div>
      </div>

      {/* Quick 1-click Subscriptions & Services Strip */}
      <div className="rb-box p-4 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
          Agregar rápido en 1 clic
        </p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_BILL_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => openNewPreset(p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors hover:bg-white/10"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            >
              <span>{p.icon}</span>
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Pending List with Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
              Activos ({filteredPending.length})
            </h3>
            {filteredMonthlyTotal > 0 && (
              <span className="rb-tag rb-tag-warn">
                Estimado en esta vista: {formatMoney(filteredMonthlyTotal, primaryCurrency, privacyMode)}/mes
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1 p-1 rounded-full" style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}>
            {([
              ['all', 'Todos'],
              ['subscriptions', 'Suscripciones'],
              ['fixed', 'Servicios / Fijos'],
              ['once', 'Únicos'],
            ] as Array<[BillTabFilter, string]>).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setBillFilter(id)}
                className="px-3 py-1 rounded-full text-[11px] font-bold transition-colors"
                style={billFilter === id ? { background: 'var(--hanko)', color: '#fff' } : { color: 'var(--ink2)' }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {filteredPending.length === 0 ? (
          <div className="rb-box p-12 text-center" style={{ color: 'var(--ink3)' }}>
            <CalendarClock className="w-9 h-9 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Sin pagos en esta vista
            </p>
            <p className="text-xs mt-1">
              Usa los botones rápidos de arriba para agregar Netflix, HBO, luz, agua o alquiler.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredPending.map((bill) => {
              const cat = data.categories.find((c) => c.id === bill.categoryId);
              const acc = data.accounts.find((a) => a.id === bill.accountId);
              const days = daysUntil(bill.dueDate);
              const badge =
                days < 0
                  ? { text: `Vencido (${Math.abs(days)}d)`, cls: 'rb-tag-bad' }
                  : days === 0
                    ? { text: 'Vence HOY', cls: 'rb-tag-warn' }
                    : days <= 5
                      ? { text: `En ${days} días`, cls: 'rb-tag-warn' }
                      : { text: `En ${days} días`, cls: 'rb-tag-blue' };

              return (
                <div key={bill.id} className="rb-box p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0"
                        style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
                      >
                        {cat?.icon || '🧾'}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold truncate" style={{ color: 'var(--ink)' }}>
                          {bill.name}
                        </h4>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                          <span>{formatFullDate(bill.dueDate)}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="w-3 h-3" /> {FREQ_LABELS[bill.frequency]}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className={`rb-tag ${badge.cls}`}>{badge.text}</span>
                  </div>

                  {bill.notes && (
                    <p
                      className="text-xs px-3 py-2 rounded-xl"
                      style={{ background: 'var(--glass2)', color: 'var(--ink2)' }}
                    >
                      {bill.notes}
                    </p>
                  )}

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-3"
                    style={{ borderTop: '1px solid var(--line)' }}
                  >
                    <div>
                      <p className="font-num text-lg font-extrabold" style={{ color: 'var(--ink)' }}>
                        {formatMoney(bill.amount, bill.currency, privacyMode)}
                        {bill.frequency !== 'monthly' && bill.frequency !== 'once' && (
                          <span className="ml-1.5 text-[11px] font-semibold" style={{ color: 'var(--ink3)' }}>
                            (≈ {formatMoney(toMonthlyEquivalent(convertCurrency(bill.amount, bill.currency, primaryCurrency, data.settings), bill.frequency), primaryCurrency, privacyMode)}/mes)
                          </span>
                        )}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                        Cuenta: {acc?.name || 'Sin asignar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(bill)}
                        className="rb-btn-ghost h-9 px-3 text-xs"
                        title="Editar gasto recurrente"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`¿Eliminar "${bill.name}"?`)) deleteBill(bill.id);
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10"
                        style={{ color: 'var(--bad)' }}
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => openPayDialog(bill)} className="rb-btn h-9 px-3.5 text-xs">
                        <CheckCircle2 className="w-4 h-4" /> Pagar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {paidOnceBills.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
            Pagos Únicos Completados
          </h3>
          <div className="rb-box divide-y" style={{ borderColor: 'var(--line)' }}>
            {paidOnceBills.map((bill) => (
              <div
                key={bill.id}
                className="flex items-center justify-between px-5 py-3.5 opacity-75"
                style={{ borderColor: 'var(--line)' }}
              >
                <div>
                  <p className="text-sm font-semibold line-through" style={{ color: 'var(--ink2)' }}>
                    {bill.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--ink3)' }}>
                    Pagado · {formatFullDate(bill.dueDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-num text-sm font-bold" style={{ color: 'var(--ok)' }}>
                    {formatMoney(bill.amount, bill.currency, privacyMode)}
                  </span>
                  <button
                    onClick={() => unmarkBillPaid(bill.id)}
                    className="p-1.5 rounded-full hover:bg-white/10"
                    style={{ color: 'var(--warn)' }}
                    title="Volver a pendiente"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteBill(bill.id)}
                    className="p-1.5 rounded-full hover:bg-white/10"
                    style={{ color: 'var(--bad)' }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Pago Programado' : 'Nueva Cuenta por Pagar'}
        subtitle="Si es recurrente, al pagarlo avanzará automáticamente al próximo mes"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Nombre del pago / servicio
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Recibo de Luz, Alquiler, Netflix, Cuota auto..."
              className="rb-input text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Monto estimado
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="rb-input font-num font-bold text-sm"
              />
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Fecha de vencimiento
              </label>
              <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rb-input text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Frecuencia
              </label>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as BillFrequency)} className="rb-input text-sm">
                {Object.entries(FREQ_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Categoría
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
                Cuenta habitual de pago
              </label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="rb-input text-sm">
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Notas / Código de suministro
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Suministro 123456, débito automático..."
              className="rb-input text-sm"
            />
          </div>

          <button type="submit" className="rb-btn w-full h-11 text-sm">
            {editing ? 'Guardar Cambios' : 'Guardar Cuenta por Pagar'}
          </button>
        </form>
      </Modal>

      {/* Confirm Pay Modal */}
      <Modal
        open={!!payingBill}
        onClose={() => setPayingBill(null)}
        title={`Pagar: ${payingBill?.name || ''}`}
        subtitle="Se registrará como gasto y se descontará de tu cuenta"
      >
        <form onSubmit={handleConfirmPay} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Monto exacto pagado
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="rb-input font-num text-xl font-extrabold py-3"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Cuenta de pago
              </label>
              <select value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)} className="rb-input text-sm">
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Fecha
              </label>
              <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Confirmar Pago
          </button>
        </form>
      </Modal>
    </div>
  );
};
