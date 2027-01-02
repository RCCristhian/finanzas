import React, { useState, useMemo } from 'react';
import { Plus, CalendarClock, Pencil, Trash2, RotateCcw } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { MonthlySummaryCard } from './MonthlySummaryCard';
import { PayBillModal } from './PayBillModal';
import { Bill, BillFrequency, Currency } from '../types';
import { convertCurrency, daysUntil, formatFullDate, formatMoney, formatShortDate, getTodayISO } from '../utils/format';
import { isAutoBill, paysAlone } from '../utils/autopay';
import { useToday } from '../utils/today';
import {
  forecastMonths,
  groupOf,
  GROUPS,
  isInstallmentBill,
  summarizeMonthly,
  toMonthlyEquivalent,
} from '../utils/recurring';

const FREQ_LABELS: Record<BillFrequency, string> = {
  once: 'Pago único',
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  bimonthly: 'Bimestral',
  yearly: 'Anual',
};

const QUICK_BILL_PRESETS: Array<{ label: string; icon: string; categoryId: string; currency: Currency; isInstallment?: boolean }> = [
  { label: 'MercadoLibre (Cuotas)', icon: '🛒', categoryId: 'cat_shopping', currency: 'PEN', isInstallment: true },
  { label: 'Compra en Cuotas', icon: '💳', categoryId: 'cat_shopping', currency: 'PEN', isInstallment: true },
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

const shortMonthLabel = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number);
  const lbl = new Date(y, (m || 1) - 1, 1).toLocaleDateString('es-PE', { month: 'short', year: '2-digit' });
  return lbl.charAt(0).toUpperCase() + lbl.slice(1).replace('.', '');
};

export const BillsView: React.FC = () => {
  const { data, accounts, saveBill, deleteBill, unmarkBillPaid } = useFinance();
  const today = useToday();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [payingBill, setPayingBill] = useState<Bill | null>(null);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [categoryId, setCategoryId] = useState('cat_utilities');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  const [isInstallment, setIsInstallment] = useState(false);
  const [remainingCuotas, setRemainingCuotas] = useState('3');
  const [totalCuotas, setTotalCuotas] = useState('');
  const [notes, setNotes] = useState('');
  // Sin elegir: solas las suscripciones, a mano lo demás
  const [autoPick, setAutoPick] = useState<boolean | null>(null);
  const autoOn = autoPick ?? (!isInstallment && categoryId === 'cat_subscriptions');

  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense' && (!c.hidden || c.id === categoryId)),
    [data.categories, categoryId]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setCurrency(primaryCurrency);
    setCategoryId(expenseCategories[0]?.id || 'cat_utilities');
    setAccountId(accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setFrequency('monthly');
    setIsInstallment(false);
    setRemainingCuotas('3');
    setTotalCuotas('');
    setNotes('');
    setAutoPick(null);
    setModalOpen(true);
  };

  const openNewPreset = (p: (typeof QUICK_BILL_PRESETS)[number]) => {
    setEditing(null);
    setName(p.isInstallment ? (p.label === 'MercadoLibre (Cuotas)' ? 'MercadoLibre - ' : '') : p.label);
    setAmount('');
    setCurrency(p.currency);
    setCategoryId(p.categoryId);
    setAccountId(accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setFrequency('monthly');
    setIsInstallment(Boolean(p.isInstallment));
    setRemainingCuotas('3');
    setTotalCuotas('');
    setNotes('');
    setAutoPick(null);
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
    const hasCuotas = typeof bill.remainingInstallments === 'number' && bill.remainingInstallments > 0;
    setIsInstallment(hasCuotas);
    setRemainingCuotas(hasCuotas ? String(bill.remainingInstallments) : '3');
    setTotalCuotas(bill.totalInstallments ? String(bill.totalInstallments) : '');
    setNotes(bill.notes || '');
    setAutoPick(bill.autoFrom === undefined ? null : isAutoBill(bill));
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!name.trim() || !num || num <= 0) return;
    const remN = isInstallment ? Math.max(1, parseInt(remainingCuotas, 10) || 1) : undefined;
    const totN = isInstallment ? Math.max(remN || 1, parseInt(totalCuotas, 10) || (remN || 1)) : undefined;
    saveBill({
      id: editing?.id,
      name: name.trim(),
      amount: num,
      currency,
      categoryId,
      accountId,
      dueDate,
      frequency: isInstallment ? 'monthly' : frequency,
      status: editing?.status || 'pending',
      autoFrom: !autoOn ? '' : editing && isAutoBill(editing) ? editing.autoFrom : today,
      remainingInstallments: remN,
      totalInstallments: totN,
      notes: notes.trim() || undefined,
      paidHistory: editing?.paidHistory || [],
    });
    setModalOpen(false);
  };

  const pendingBills = useMemo(
    () => data.bills.filter((b) => b.status === 'pending').sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [data.bills]
  );

  const summary = useMemo(() => summarizeMonthly(data.bills, data.settings), [data.bills, data.settings]);
  const forecast = useMemo(() => forecastMonths(data.bills, data.settings), [data.bills, data.settings, today]);
  const forecastMax = Math.max(1, ...forecast.map((m) => m.total));

  const oncePending = pendingBills.filter((b) => b.frequency === 'once' && !isInstallmentBill(b));
  const sections = [
    ...GROUPS.map((g) => ({
      ...g,
      bills: pendingBills.filter((b) => !oncePending.includes(b) && groupOf(b) === g.id),
      total: summary.amount[g.id],
    })),
    ...(oncePending.length > 0
      ? [
          {
            id: 'once' as const,
            label: 'Pagos únicos',
            color: 'var(--ok)',
            bills: oncePending,
            total: oncePending.reduce(
              (sum, b) => sum + convertCurrency(b.amount, b.currency, primaryCurrency, data.settings),
              0
            ),
          },
        ]
      : []),
  ];

  const renderBill = (bill: Bill) => {
    const cat = data.categories.find((c) => c.id === bill.categoryId);
    const days = daysUntil(bill.dueDate);
    const alone = paysAlone(bill);
    const left = bill.remainingInstallments || 0;
    const total = Math.max(left, bill.totalInstallments || left);
    const when =
      days < 0
        ? `Venció hace ${Math.abs(days)} ${days === -1 ? 'día' : 'días'}`
        : alone
          ? `Se paga solo ${days === 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${formatShortDate(bill.dueDate)}, en ${days} días`}`
        : days === 0
          ? 'Vence hoy'
          : days === 1
            ? 'Vence mañana'
            : `${formatShortDate(bill.dueDate)}, en ${days} días`;
    return (
      <li key={bill.id} className="px-5 py-4" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-start gap-3">
          <span className="text-xl leading-6 shrink-0" aria-hidden="true">
            {cat?.icon || '🧾'}
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-[15px] font-bold leading-6 break-words" style={{ color: 'var(--ink)' }}>
              {bill.name}
            </h4>
            <p className="text-xs mt-0.5" style={{ color: alone ? 'var(--ok)' : days < 0 ? 'var(--bad)' : days <= 3 ? 'var(--warn)' : 'var(--ink2)' }}>
              {when}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-num text-[17px] leading-6 font-extrabold" style={{ color: 'var(--ink)' }}>
              {formatMoney(bill.amount, bill.currency, privacyMode)}
            </p>
            {bill.frequency !== 'monthly' && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                {FREQ_LABELS[bill.frequency]}
                {bill.frequency !== 'once' &&
                  `, ${formatMoney(
                    toMonthlyEquivalent(
                      convertCurrency(bill.amount, bill.currency, primaryCurrency, data.settings),
                      bill.frequency
                    ),
                    primaryCurrency,
                    privacyMode
                  )} al mes`}
              </p>
            )}
          </div>
        </div>

        {isInstallmentBill(bill) && (
          <div className="mt-3">
            <div className="flex gap-1" aria-hidden="true">
              {Array.from({ length: Math.min(total, 36) }, (_, i) => (
                <span
                  key={i}
                  className="h-1.5 flex-1 rounded-[2px]"
                  style={{ background: i < total - left ? 'var(--blue)' : 'var(--glass3)' }}
                />
              ))}
            </div>
            <p className="flex justify-between gap-2 text-xs mt-1.5" style={{ color: 'var(--ink2)' }}>
              <span>
                {left === 1 ? 'Falta 1 cuota' : `Faltan ${left} cuotas`}
                {total > left ? ` de ${total}` : ''}
              </span>
              <span>Por pagar {formatMoney(bill.amount * left, bill.currency, privacyMode)}</span>
            </p>
          </div>
        )}

        {bill.notes && (
          <p className="text-xs mt-2" style={{ color: 'var(--ink2)' }}>
            {bill.notes}
          </p>
        )}

        <div className="flex items-center gap-1 mt-3">
          {alone ? (
            <span className="flex-1" />
          ) : (
            <button type="button" onClick={() => setPayingBill(bill)} className="rb-btn-ghost flex-1 h-9">
              Pagar
            </button>
          )}
          <button type="button" onClick={() => openEdit(bill)} className="rb-icon-btn" aria-label={`Editar ${bill.name}`} title="Editar">
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`¿Eliminar "${bill.name}"?`)) deleteBill(bill.id);
            }}
            className="rb-icon-btn"
            aria-label={`Eliminar ${bill.name}`}
            title="Eliminar"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </li>
    );
  };

  const paidOnceBills = useMemo(
    () => data.bills.filter((b) => b.status === 'paid').sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [data.bills]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
          Fijos, suscripciones y cuotas
        </h1>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Agregar gasto
        </button>
      </div>

      <MonthlySummaryCard summary={summary} />

      {/* Agregar con un toque */}
      <div className="flex gap-2 overflow-x-auto rb-scroll-hide -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
        {QUICK_BILL_PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => openNewPreset(p)} className="rb-btn-ghost h-9 px-3.5 text-xs shrink-0">
            <span aria-hidden="true">{p.icon}</span>
            {p.label}
          </button>
        ))}
      </div>

      {summary.total > 0 && (
        <section className="rb-box p-5 sm:p-7">
          <h2 className="text-[17px] font-bold" style={{ color: 'var(--ink)' }}>
            Lo que pagarás los próximos 6 meses
          </h2>
          <div className="overflow-x-auto rb-scroll-hide -mx-5 px-5 sm:mx-0 sm:px-0">
            <ol className="grid grid-cols-6 gap-3 sm:gap-6 mt-6 min-w-[540px]">
              {forecast.map((m) => (
                <li key={m.ym} className="flex flex-col">
                  <div className="h-[190px] flex flex-col justify-end">
                    <p className="font-num text-sm sm:text-base font-extrabold mb-2" style={{ color: 'var(--ink)' }}>
                      {formatMoney(m.total, primaryCurrency, privacyMode)}
                    </p>
                    <div className="rb-grow-y flex flex-col gap-[3px]" style={{ height: `${(m.total / forecastMax) * 84}%` }}>
                      {[...GROUPS].reverse().map((g) =>
                        m.amount[g.id] > 0 ? (
                          <span
                            key={g.id}
                            className="rounded-[4px] min-h-[4px]"
                            style={{ flexGrow: m.amount[g.id], flexBasis: 0, background: g.color }}
                            title={`${g.label}: ${formatMoney(m.amount[g.id], primaryCurrency, privacyMode)}`}
                          />
                        ) : null
                      )}
                    </div>
                  </div>
                  <p className="text-[13px] font-semibold pt-2.5 mt-2.5" style={{ color: 'var(--ink)', borderTop: '1px solid var(--line)' }}>
                    {shortMonthLabel(m.ym)}
                  </p>
                  {m.finishing.length > 0 && (
                    <p className="text-xs mt-1 leading-snug" style={{ color: 'var(--ok)' }}>
                      Terminas {m.finishing.join(' y ')}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {pendingBills.length === 0 ? (
        <div className="rb-box p-12 text-center">
          <CalendarClock className="w-9 h-9 mx-auto mb-3" style={{ color: 'var(--ink3)' }} />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            Todavía no hay gastos fijos
          </p>
          <p className="text-sm mt-1" style={{ color: 'var(--ink2)' }}>
            Toca Netflix, Luz o Compra en Cuotas para agregar el primero.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {sections.map((sec) => (
            <section key={sec.id} className="rb-box overflow-hidden" style={{ ['--tint' as string]: sec.color }}>
              <header className="rb-group-head px-5 py-4 flex items-baseline justify-between gap-3">
                <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>
                  {sec.label}
                </h2>
                <p className="font-num text-base font-extrabold" style={{ color: sec.color }}>
                  {formatMoney(sec.total, primaryCurrency, privacyMode)}
                  {sec.id !== 'once' && <span className="text-xs font-semibold"> al mes</span>}
                </p>
              </header>
              {sec.bills.length > 0 ? (
                <ul className="divide-y">{sec.bills.map(renderBill)}</ul>
              ) : (
                <p className="px-5 py-6 text-sm" style={{ color: 'var(--ink2)' }}>
                  Nada por aquí todavía.
                </p>
              )}
            </section>
          ))}
        </div>
      )}

      {paidOnceBills.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink3)' }}>
            Pagos completados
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
        title={editing ? `Editar ${editing.name}` : 'Agregar gasto'}
        subtitle="Al pagarlo, la fecha pasa sola al mes siguiente"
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
            {accounts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  Cuenta habitual de pago
                </label>
                <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="rb-input text-sm">
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Installments (Cuotas) Option */}
          <div className="space-y-3 p-3.5 rounded-2xl" style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}>
            <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer" style={{ color: 'var(--ink)' }}>
              <input
                type="checkbox"
                checked={isInstallment}
                onChange={(e) => {
                  setIsInstallment(e.target.checked);
                  if (e.target.checked) setFrequency('monthly');
                }}
                style={{ accentColor: 'var(--hanko)' }}
              />
              <span>Es una compra en cuotas (MercadoLibre, tarjeta, etc.)</span>
            </label>
            {isInstallment && (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                      Cuotas que te faltan *
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="60"
                      required
                      value={remainingCuotas}
                      onChange={(e) => setRemainingCuotas(e.target.value)}
                      placeholder="Ej. 4"
                      className="rb-input font-num text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                      Total de cuotas (opcional)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="60"
                      value={totalCuotas}
                      onChange={(e) => setTotalCuotas(e.target.value)}
                      placeholder="Ej. 6"
                      className="rb-input font-num text-sm"
                    />
                  </div>
                </div>
                {parseFloat(amount) > 0 && parseInt(remainingCuotas, 10) > 0 && (
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--blue)' }}>
                    Total restante: {formatMoney(parseFloat(amount) * parseInt(remainingCuotas, 10), currency, false)} · Al pagar cada cuota se descontará automáticamente hasta llegar a 0.
                  </p>
                )}
              </div>
            )}
          </div>

          <label className="flex items-start gap-3 px-4 py-3 rounded-2xl cursor-pointer" style={{ background: 'var(--glass2)' }}>
            <input type="checkbox" checked={autoOn} onChange={(e) => setAutoPick(e.target.checked)} className="w-5 h-5 mt-0.5 shrink-0" />
            <span>
              <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                Pagar solo en su fecha
              </span>
              <span className="block text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                Se descuenta de tu saldo sin tocar «Pagar».
              </span>
            </span>
          </label>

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
            {editing ? 'Guardar cambios' : 'Guardar gasto'}
          </button>
        </form>
      </Modal>

      <PayBillModal bill={payingBill} onClose={() => setPayingBill(null)} />
    </div>
  );
};
