import React, { useState, useMemo } from 'react';
import { Plus, CheckCircle2, CalendarClock, Repeat, Pencil, Trash2, RotateCcw, CreditCard } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Bill, BillFrequency, Currency } from '../types';
import { convertCurrency, daysUntil, formatFullDate, formatMoney, getTodayISO, shiftMonth } from '../utils/format';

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

const toMonthlyEquivalent = (amount: number, frequency: BillFrequency): number => {
  if (frequency === 'weekly') return (amount * 52) / 12;
  if (frequency === 'biweekly') return (amount * 24) / 12;
  if (frequency === 'monthly') return amount;
  if (frequency === 'bimonthly') return amount / 2;
  if (frequency === 'yearly') return amount / 12;
  return 0;
};

type BillTabFilter = 'all' | 'subscriptions' | 'installments' | 'fixed' | 'once';

const monthDiff = (fromYm: string, toYm: string): number => {
  const [y1, m1] = fromYm.split('-').map(Number);
  const [y2, m2] = toYm.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};

const shortMonthLabel = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number);
  const lbl = new Date(y, (m || 1) - 1, 1).toLocaleDateString('es-PE', { month: 'short', year: '2-digit' });
  return lbl.charAt(0).toUpperCase() + lbl.slice(1).replace('.', '');
};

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
  const [isInstallment, setIsInstallment] = useState(false);
  const [remainingCuotas, setRemainingCuotas] = useState('3');
  const [totalCuotas, setTotalCuotas] = useState('');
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
    setIsInstallment(false);
    setRemainingCuotas('3');
    setTotalCuotas('');
    setNotes('');
    setModalOpen(true);
  };

  const openNewPreset = (p: (typeof QUICK_BILL_PRESETS)[number]) => {
    setEditing(null);
    setName(p.isInstallment ? (p.label === 'MercadoLibre (Cuotas)' ? 'MercadoLibre - ' : '') : p.label);
    setAmount('');
    setCurrency(p.currency);
    setCategoryId(p.categoryId);
    setAccountId(data.accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setFrequency('monthly');
    setIsInstallment(Boolean(p.isInstallment));
    setRemainingCuotas('3');
    setTotalCuotas('');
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
    const hasCuotas = typeof bill.remainingInstallments === 'number' && bill.remainingInstallments > 0;
    setIsInstallment(hasCuotas);
    setRemainingCuotas(hasCuotas ? String(bill.remainingInstallments) : '3');
    setTotalCuotas(bill.totalInstallments ? String(bill.totalInstallments) : '');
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
      remainingInstallments: remN,
      totalInstallments: totN,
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

  const isBillInstallment = (b: Bill) => typeof b.remainingInstallments === 'number' && b.remainingInstallments > 0;

  const filteredPending = useMemo(() => {
    return pendingBills.filter((b) => {
      if (billFilter === 'all') return true;
      if (billFilter === 'installments') return isBillInstallment(b);
      if (billFilter === 'subscriptions') return !isBillInstallment(b) && b.categoryId === 'cat_subscriptions';
      if (billFilter === 'once') return !isBillInstallment(b) && b.frequency === 'once';
      return !isBillInstallment(b) && b.frequency !== 'once' && b.categoryId !== 'cat_subscriptions';
    });
  }, [pendingBills, billFilter]);

  const {
    monthlyRecurringTotal,
    monthlySubscriptionsTotal,
    monthlyInstallmentsTotal,
    totalInstallmentsDebtLeft,
    installmentsCount,
    monthlyServicesTotal,
    filteredMonthlyTotal,
    subscriptionsCount,
    sixMonthForecast,
  } = useMemo(() => {
    let allMonthly = 0;
    let subsMonthly = 0;
    let instMonthly = 0;
    let instDebtLeft = 0;
    let instCount = 0;
    let servicesMonthly = 0;
    let subsCount = 0;
    let filteredMonthly = 0;

    pendingBills.forEach((b) => {
      const base = convertCurrency(b.amount, b.currency, primaryCurrency, data.settings);
      const mEq = toMonthlyEquivalent(base, b.frequency);
      allMonthly += mEq;
      if (isBillInstallment(b)) {
        instMonthly += mEq;
        instDebtLeft += base * (b.remainingInstallments || 0);
        instCount += 1;
      } else if (b.categoryId === 'cat_subscriptions') {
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

    // Build exact 6-month forecast starting from earliest upcoming billing month (or current month)
    const todayYm = getTodayISO().slice(0, 7);
    const earliestPendingYm = pendingBills.length > 0 ? pendingBills[0].dueDate.slice(0, 7) : todayYm;
    const startYm = earliestPendingYm > todayYm ? earliestPendingYm : todayYm;

    const forecast = Array.from({ length: 6 }, (_, idx) => {
      const ym = shiftMonth(startYm, idx);
      let fixedAmt = 0;
      let cuotasAmt = 0;
      let activeCuotas = 0;
      const finishingNames: string[] = [];

      pendingBills.forEach((b) => {
        if (b.frequency === 'once') return;
        const base = convertCurrency(b.amount, b.currency, primaryCurrency, data.settings);
        const billStartYm = b.dueDate.slice(0, 7);
        const diff = monthDiff(billStartYm, ym);

        if (isBillInstallment(b)) {
          const rem = b.remainingInstallments || 0;
          if (diff >= 0 && diff < rem) {
            cuotasAmt += base;
            activeCuotas += 1;
            if (diff === rem - 1) finishingNames.push(b.name);
          }
        } else {
          // Permanent recurring bill (subscriptions, utilities, etc.)
          if (b.frequency === 'yearly') {
            if (diff >= 0 && diff % 12 === 0) fixedAmt += base;
          } else if (b.frequency === 'bimonthly') {
            if (diff >= 0 && diff % 2 === 0) fixedAmt += base;
          } else {
            fixedAmt += toMonthlyEquivalent(base, b.frequency);
          }
        }
      });

      const total = Math.round((fixedAmt + cuotasAmt) * 100) / 100;
      return {
        ym,
        label: shortMonthLabel(ym),
        total,
        fixedAmt: Math.round(fixedAmt * 100) / 100,
        cuotasAmt: Math.round(cuotasAmt * 100) / 100,
        activeCuotas,
        finishingNames,
      };
    });

    return {
      monthlyRecurringTotal: Math.round(allMonthly * 100) / 100,
      monthlySubscriptionsTotal: Math.round(subsMonthly * 100) / 100,
      monthlyInstallmentsTotal: Math.round(instMonthly * 100) / 100,
      totalInstallmentsDebtLeft: Math.round(instDebtLeft * 100) / 100,
      installmentsCount: instCount,
      monthlyServicesTotal: Math.round(servicesMonthly * 100) / 100,
      filteredMonthlyTotal: Math.round(filteredMonthly * 100) / 100,
      subscriptionsCount: subsCount,
      sixMonthForecast: forecast,
    };
  }, [pendingBills, filteredPending, primaryCurrency, data.settings]);

  const maxForecastVal = Math.max(1, ...sixMonthForecast.map((f) => f.total));

  const paidOnceBills = useMemo(
    () => data.bills.filter((b) => b.status === 'paid').sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [data.bills]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
            Gastos Fijos, Suscripciones y Cuotas
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--ink3)' }}>
            Controla suscripciones, recibos y compras en cuotas (MercadoLibre, tarjeta) con proyección exacta mes a mes
          </p>
        </div>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nuevo Recurrente / Cuota
        </button>
      </div>

      {/* KPIs — Accurate Monthly Prorated Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Estimado Próximo Mes ({sixMonthForecast[0]?.label})</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {formatMoney(sixMonthForecast[0]?.total ?? monthlyRecurringTotal, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-white/75 mt-1">
            {pendingBills.filter((b) => b.frequency !== 'once').length} compromisos activos
          </p>
        </div>
        <div className="rb-card rb-accent-violet">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Solo Suscripciones
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: '#C49BDF' }}>
            {formatMoney(monthlySubscriptionsTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold opacity-75">/mes</span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            {subscriptionsCount} suscripción{subscriptionsCount === 1 ? '' : 'es'} · {formatMoney(monthlySubscriptionsTotal * 12, primaryCurrency, privacyMode)}/año
          </p>
        </div>
        <div className="rb-card rb-accent-blue">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Compras en Cuotas
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--blue)' }}>
            {formatMoney(monthlyInstallmentsTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold opacity-75">/mes</span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            {installmentsCount > 0
              ? `${installmentsCount} activa(s) · Restan ${formatMoney(totalInstallmentsDebtLeft, primaryCurrency, privacyMode)}`
              : 'Sin compras en cuotas activas'}
          </p>
        </div>
        <div className="rb-card rb-accent-warn">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Servicios y Fijos
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--warn)' }}>
            {formatMoney(monthlyServicesTotal, primaryCurrency, privacyMode)}
            <span className="text-xs font-semibold opacity-75">/mes</span>
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Celular, internet, luz, alquiler...
          </p>
        </div>
      </div>

      {/* 6-MONTH EXACT RECURRING FORECAST (Automatically drops finished installments!) */}
      {pendingBills.some((b) => b.frequency !== 'once') && (
        <div className="rb-box p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Proyección de Gasto Mensual (Próximos 6 Meses)
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                Solo suma los fijos y cuotas que corresponden a cada mes — verás cuánto baja tu gasto cuando terminen tus cuotas
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {sixMonthForecast.map((m, idx) => {
              const barPct = Math.max(10, Math.round((m.total / maxForecastVal) * 100));
              const fixedPct = m.total > 0 ? Math.round((m.fixedAmt / m.total) * 100) : 100;
              return (
                <div
                  key={m.ym}
                  className="p-3.5 rounded-2xl flex flex-col justify-between gap-2.5"
                  style={{
                    background: idx === 0 ? 'rgba(181, 18, 44, 0.10)' : 'var(--surface-2)',
                    border: idx === 0 ? '1px solid rgba(224, 53, 79, 0.35)' : '1px solid var(--line)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold" style={{ color: idx === 0 ? 'var(--hanko-hi)' : 'var(--ink2)' }}>
                      {m.label}
                    </span>
                    {m.activeCuotas > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: 'var(--blue-bg)', color: 'var(--blue)' }}>
                        {m.activeCuotas}c
                      </span>
                    )}
                  </div>
                  <p className="font-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                    {formatMoney(m.total, primaryCurrency, privacyMode)}
                  </p>
                  <div className="w-full h-1.5 rounded-full overflow-hidden flex" style={{ background: 'rgba(255,255,255,0.08)' }}>
                    <div style={{ width: `${Math.round((barPct * fixedPct) / 100)}%`, background: 'var(--warn)' }} />
                    {m.cuotasAmt > 0 && (
                      <div style={{ width: `${Math.max(4, barPct - Math.round((barPct * fixedPct) / 100))}%`, background: 'var(--blue)' }} />
                    )}
                  </div>
                  <div className="text-[10px] leading-snug" style={{ color: 'var(--ink3)' }}>
                    {m.cuotasAmt > 0 ? (
                      <>
                        <span>Fijos {formatMoney(m.fixedAmt, primaryCurrency, privacyMode)}</span>
                        <span className="block" style={{ color: 'var(--blue)' }}>
                          Cuotas {formatMoney(m.cuotasAmt, primaryCurrency, privacyMode)}
                        </span>
                      </>
                    ) : (
                      <span>Solo fijos / susc.</span>
                    )}
                    {m.finishingNames.length > 0 && (
                      <span className="block font-bold mt-0.5 truncate" style={{ color: 'var(--ok)' }} title={m.finishingNames.join(', ')}>
                        ✓ Termina: {m.finishingNames[0]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
              ['installments', 'Cuotas'],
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

                  {isBillInstallment(bill) && (
                    <div
                      className="px-3.5 py-2.5 rounded-xl space-y-1.5"
                      style={{ background: 'var(--blue-bg)', border: '1px solid rgba(157, 184, 240, 0.25)' }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold inline-flex items-center gap-1.5" style={{ color: 'var(--blue)' }}>
                          <CreditCard className="w-3.5 h-3.5" />
                          Faltan {bill.remainingInstallments} cuota{bill.remainingInstallments === 1 ? '' : 's'}
                          {bill.totalInstallments && bill.totalInstallments > (bill.remainingInstallments || 0)
                            ? ` (de ${bill.totalInstallments})`
                            : ''}
                        </span>
                        <span className="font-num font-bold text-[11px]" style={{ color: 'var(--ink)' }}>
                          Restan {formatMoney(bill.amount * (bill.remainingInstallments || 0), bill.currency, privacyMode)}
                        </span>
                      </div>
                      {bill.totalInstallments && bill.totalInstallments > 1 && (
                        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.12)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(8, Math.round(((bill.totalInstallments - (bill.remainingInstallments || 0)) / bill.totalInstallments) * 100))}%`,
                              background: 'var(--blue)',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}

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
