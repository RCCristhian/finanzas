import React, { useState, useMemo } from 'react';
import {
  Plus,
  CheckCircle2,
  CalendarClock,
  Repeat,
  Pencil,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Bill, BillFrequency, Currency } from '../types';
import {
  convertCurrency,
  daysUntil,
  formatFullDate,
  formatMoney,
  getTodayISO,
} from '../utils/format';

const FREQ_LABELS: Record<BillFrequency, string> = {
  once: 'Pago único',
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  bimonthly: 'Bimestral',
  yearly: 'Anual',
};

export const BillsView: React.FC = () => {
  const { data, saveBill, deleteBill, payBill, unmarkBillPaid } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());

  // Form state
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
    () =>
      data.bills
        .filter((b) => b.status === 'pending')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [data.bills]
  );

  const paidOnceBills = useMemo(
    () =>
      data.bills
        .filter((b) => b.status === 'paid')
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [data.bills]
  );

  const totalPending = pendingBills.reduce(
    (s, b) => s + convertCurrency(b.amount, b.currency, primaryCurrency, data.settings),
    0
  );
  const monthlyRecurringCommitment = pendingBills
    .filter((b) => b.frequency === 'monthly')
    .reduce(
      (s, b) => s + convertCurrency(b.amount, b.currency, primaryCurrency, data.settings),
      0
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Cuentas por Pagar y Pagos Fijos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Recibos, alquiler, servicios, suscripciones y pagos programados
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Agregar Pago Pendiente
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-400 font-semibold uppercase">Total por Pagar</p>
          <p className="text-2xl font-extrabold font-mono-num text-amber-500 mt-1">
            {formatMoney(totalPending, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{pendingBills.length} compromisos activos</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-400 font-semibold uppercase">Gastos Fijos Mensuales</p>
          <p className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatMoney(monthlyRecurringCommitment, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Recibos y suscripciones mensuales</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-400 font-semibold uppercase">Vencidos / Urgentes</p>
          <p className="text-2xl font-extrabold font-mono-num text-rose-500 mt-1">
            {pendingBills.filter((b) => daysUntil(b.dueDate) <= 3).length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Vencen hoy, atrasados o en ≤3 días</p>
        </div>
      </div>

      {/* Pending List */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
          Pendientes ({pendingBills.length})
        </h3>
        {pendingBills.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
            <CalendarClock className="w-9 h-9 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No tienes pagos pendientes registrados
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Agrega tu alquiler, luz, agua, internet, plan celular, Netflix o cualquier cuota para nunca olvidar una fecha.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingBills.map((bill) => {
              const cat = data.categories.find((c) => c.id === bill.categoryId);
              const acc = data.accounts.find((a) => a.id === bill.accountId);
              const days = daysUntil(bill.dueDate);
              const badge =
                days < 0
                  ? { text: `Vencido (${Math.abs(days)}d)`, cls: 'bg-rose-500/15 text-rose-500' }
                  : days === 0
                    ? { text: 'Vence HOY', cls: 'bg-amber-500/20 text-amber-500' }
                    : days <= 5
                      ? { text: `En ${days} días`, cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' }
                      : { text: `En ${days} días`, cls: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' };

              return (
                <div
                  key={bill.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xl shrink-0">
                        {cat?.icon || '🧾'}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white truncate">
                          {bill.name}
                        </h4>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>{formatFullDate(bill.dueDate)}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="w-3 h-3" /> {FREQ_LABELS[bill.frequency]}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${badge.cls}`}>
                      {badge.text}
                    </span>
                  </div>

                  {bill.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-lg">
                      {bill.notes}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-lg font-extrabold font-mono-num text-slate-900 dark:text-white">
                        {formatMoney(bill.amount, bill.currency, privacyMode)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Cuenta: {acc?.name || 'Sin asignar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openEdit(bill)}
                        className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`¿Eliminar "${bill.name}"?`)) deleteBill(bill.id);
                        }}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openPayDialog(bill)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
                      >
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

      {/* Paid one-time bills */}
      {paidOnceBills.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-500">Pagos Únicos Completados</h3>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {paidOnceBills.map((bill) => (
              <div key={bill.id} className="flex items-center justify-between px-4 py-3 opacity-75">
                <div>
                  <p className="text-sm font-semibold line-through text-slate-600 dark:text-slate-400">
                    {bill.name}
                  </p>
                  <p className="text-xs text-slate-400">Pagado · {formatFullDate(bill.dueDate)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono-num font-bold text-emerald-500">
                    {formatMoney(bill.amount, bill.currency, privacyMode)}
                  </span>
                  <button
                    onClick={() => unmarkBillPaid(bill.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500"
                    title="Volver a pendiente"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteBill(bill.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create/Edit Bill Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Pago Programado' : 'Nueva Cuenta por Pagar'}
        subtitle="Si es recurrente, al marcarlo pagado avanzará automáticamente al próximo período"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Nombre del pago / servicio</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Recibo de Luz, Alquiler, Netflix, Cuota auto..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Monto estimado</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num font-bold"
              />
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Fecha de vencimiento</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as BillFrequency)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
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
              <label className="block text-xs font-semibold mb-1">Categoría</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta habitual de pago</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Notas / Código de suministro</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Nro. suministro 123456, débito automático..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-md"
          >
            {editing ? 'Guardar Cambios' : 'Guardar Cuenta por Pagar'}
          </button>
        </form>
      </Modal>

      {/* Confirm Pay Modal */}
      <Modal
        open={!!payingBill}
        onClose={() => setPayingBill(null)}
        title={`Pagar: ${payingBill?.name || ''}`}
        subtitle="Se registrará automáticamente como gasto y se descontará de la cuenta elegida"
      >
        <form onSubmit={handleConfirmPay} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Monto exacto pagado</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta con la que pagas</label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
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
              <label className="block text-xs font-semibold mb-1">Fecha de pago</label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Confirmar Pago
          </button>
        </form>
      </Modal>
    </div>
  );
};
