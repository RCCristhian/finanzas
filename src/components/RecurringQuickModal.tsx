import React, { useState, useEffect, useRef } from 'react';
import { Repeat, Tv, Briefcase } from 'lucide-react';
import { Modal } from './Modal';
import { useFinance } from '../context/FinanceContext';
import { BillFrequency, Currency, IncomeFrequency } from '../types';
import { getTodayISO } from '../utils/format';
import { addDays, canAuto } from '../utils/salary';

export type RecurringQuickMode = 'expense' | 'income';

interface RecurringQuickModalProps {
  open: boolean;
  mode: RecurringQuickMode;
  onClose: () => void;
}

const SUBSCRIPTION_PRESETS: Array<{
  label: string;
  icon: string;
  categoryId: string;
  currency?: Currency;
  defaultFreq?: BillFrequency;
}> = [
  { label: 'MercadoLibre (Cuotas)', icon: '🛒', categoryId: 'cat_shopping', currency: 'PEN' },
  { label: 'Netflix', icon: '🎬', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'HBO / Max', icon: '🟣', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Spotify', icon: '🎵', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Disney+', icon: '✨', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'Amazon Prime', icon: '📦', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'YouTube Premium', icon: '▶️', categoryId: 'cat_subscriptions', currency: 'PEN' },
  { label: 'iCloud / Drive', icon: '☁️', categoryId: 'cat_subscriptions', currency: 'USD' },
  { label: 'ChatGPT / IA', icon: '🤖', categoryId: 'cat_subscriptions', currency: 'USD' },
  { label: 'Alquiler', icon: '🏠', categoryId: 'cat_housing', currency: 'PEN' },
  { label: 'Recibo de Luz', icon: '⚡', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Recibo de Agua', icon: '💧', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Internet Hogar', icon: '🌐', categoryId: 'cat_utilities', currency: 'PEN' },
  { label: 'Plan Celular', icon: '📱', categoryId: 'cat_telecom', currency: 'PEN' },
  { label: 'Gimnasio', icon: '💪', categoryId: 'cat_personal', currency: 'PEN' },
];

const INCOME_PRESETS: Array<{
  label: string;
  icon: string;
  categoryId: string;
  freq: IncomeFrequency;
  days: string;
}> = [
  { label: 'Sueldo Mensual', icon: '💼', categoryId: 'cat_salary', freq: 'monthly', days: '31' },
  { label: 'Sueldo Quincenal', icon: '📆', categoryId: 'cat_salary', freq: 'biweekly', days: '15, 30' },
  { label: 'Freelance Fijo', icon: '💻', categoryId: 'cat_freelance', freq: 'monthly', days: '15' },
  { label: 'Alquiler / Renta', icon: '🏠', categoryId: 'cat_other_inc', freq: 'monthly', days: '5' },
  { label: 'Negocio / Ventas', icon: '🏪', categoryId: 'cat_business', freq: 'monthly', days: '28' },
  { label: 'Gratificación / Bono', icon: '🎉', categoryId: 'cat_bonus', freq: 'yearly', days: '15' },
];

export const RecurringQuickModal: React.FC<RecurringQuickModalProps> = ({
  open,
  mode,
  onClose,
}) => {
  const { data, accounts, saveBill, saveIncomeSource, payBill, notify } = useFinance();
  const primaryCurrency = data.settings.primaryCurrency;

  const [tab, setTab] = useState<RecurringQuickMode>(mode);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [categoryId, setCategoryId] = useState('cat_subscriptions');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [billFreq, setBillFreq] = useState<BillFrequency>('monthly');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [incFreq, setIncFreq] = useState<IncomeFrequency>('monthly');
  const [payDays, setPayDays] = useState('31');
  const [notes, setNotes] = useState('');
  const [auto, setAuto] = useState(true);
  const [logNow, setLogNow] = useState(false);
  const [autoPick, setAutoPick] = useState<boolean | null>(null);
  const [isInstallment, setIsInstallment] = useState(false);
  const [remainingCuotas, setRemainingCuotas] = useState('3');
  const [totalCuotas, setTotalCuotas] = useState('');
  const autoOn = autoPick ?? (!isInstallment && categoryId === 'cat_subscriptions');

  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(mode);
    setName('');
    setAmount('');
    setCurrency(primaryCurrency);
    setAccountId(accounts[0]?.id || '');
    setDueDate(getTodayISO());
    setBillFreq('monthly');
    setIncFreq('monthly');
    setPayDays('31');
    setNotes('');
    setAuto(true);
    setAutoPick(null);
    setLogNow(false);
    setIsInstallment(false);
    setRemainingCuotas('3');
    setTotalCuotas('');
    setCategoryId(mode === 'expense' ? 'cat_subscriptions' : 'cat_salary');
  }, [open, mode, primaryCurrency, accounts]);

  const selectExpensePreset = (p: (typeof SUBSCRIPTION_PRESETS)[number]) => {
    setName(p.label === 'MercadoLibre (Cuotas)' ? 'MercadoLibre - ' : p.label);
    setCategoryId(p.categoryId);
    if (p.currency) setCurrency(p.currency);
    if (p.defaultFreq) setBillFreq(p.defaultFreq);
    setIsInstallment(p.label === 'MercadoLibre (Cuotas)');
    window.setTimeout(() => amountInputRef.current?.focus(), 40);
  };

  const selectIncomePreset = (p: (typeof INCOME_PRESETS)[number]) => {
    setName(p.label);
    setCategoryId(p.categoryId);
    setIncFreq(p.freq);
    setPayDays(p.days);
    window.setTimeout(() => amountInputRef.current?.focus(), 40);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!name.trim() || !num || num <= 0) {
      notify('Ingresa un nombre y un monto mayor a 0', 'error');
      return;
    }

    if (tab === 'expense') {
      const savedId = `bill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const remN = isInstallment ? Math.max(1, parseInt(remainingCuotas, 10) || 1) : undefined;
      const totN = isInstallment ? Math.max(remN || 1, parseInt(totalCuotas, 10) || (remN || 1)) : undefined;
      saveBill({
        id: savedId,
        name: name.trim(),
        amount: num,
        currency,
        categoryId,
        accountId,
        dueDate,
        frequency: isInstallment ? 'monthly' : billFreq,
        status: 'pending',
        // Si se registra pagado hoy, lo automático empieza con la siguiente fecha
        autoFrom: autoOn ? addDays(getTodayISO(), logNow ? 1 : 0) : '',
        remainingInstallments: remN,
        totalInstallments: totN,
        notes: notes.trim() || undefined,
      });
      if (logNow) {
        window.setTimeout(() => payBill(savedId, num, accountId, getTodayISO()), 30);
      }
    } else {
      const days = payDays
        .split(/[,\s]+/)
        .map((s) => parseInt(s, 10))
        .filter((n) => !isNaN(n) && n >= 1 && n <= 31);
      saveIncomeSource({
        name: name.trim(),
        amount: num,
        currency,
        categoryId,
        accountId,
        frequency: incFreq,
        payDays: days.length ? days : [31],
        active: true,
        autoFrom: auto && canAuto(incFreq) ? addDays(getTodayISO(), -1) : undefined,
        notes: notes.trim() || undefined,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tab === 'expense' ? 'Agregar Gasto Recurrente / Suscripción' : 'Agregar Ingreso Recurrente / Sueldo'}
      subtitle={
        tab === 'expense'
          ? 'Elige un servicio rápido (Netflix, HBO, Luz, Alquiler...) o escribe el tuyo'
          : 'Configura tu sueldo, quincena o ingreso fijo mensual en segundos'
      }
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Switcher */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-full"
          style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
        >
          <button
            type="button"
            onClick={() => {
              setTab('expense');
              setCategoryId('cat_subscriptions');
              setName('');
            }}
            className="flex items-center justify-center gap-2 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all"
            style={
              tab === 'expense'
                ? { background: 'var(--hanko)', color: '#fff' }
                : { color: 'var(--ink2)' }
            }
          >
            <Tv className="w-4 h-4" /> Gasto Fijo / Suscripción
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('income');
              setCategoryId('cat_salary');
              setName('');
            }}
            className="flex items-center justify-center gap-2 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all"
            style={
              tab === 'income'
                ? { background: 'var(--ok)', color: '#111210' }
                : { color: 'var(--ink2)' }
            }
          >
            <Briefcase className="w-4 h-4" /> Ingreso Recurrente
          </button>
        </div>

        {/* 1-Click Presets */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--ink3)' }}>
            {tab === 'expense' ? 'Selección rápida (1 clic)' : 'Tipo de ingreso frecuente'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {tab === 'expense'
              ? SUBSCRIPTION_PRESETS.map((p) => {
                  const active = name === p.label;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => selectExpensePreset(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
                      style={
                        active
                          ? { background: 'var(--hanko)', color: '#fff', border: '1px solid var(--hanko-hi)' }
                          : { background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }
                      }
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  );
                })
              : INCOME_PRESETS.map((p) => {
                  const active = name === p.label;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => selectIncomePreset(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
                      style={
                        active
                          ? { background: 'var(--ok)', color: '#111210', border: '1px solid var(--ok)' }
                          : { background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }
                      }
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  );
                })}
          </div>
        </div>

        {/* Name + Amount + Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Nombre
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tab === 'expense' ? 'Ej. Netflix, HBO, Luz...' : 'Ej. Mi Sueldo...'}
              className="rb-input text-sm"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Monto
            </label>
            <input
              ref={amountInputRef}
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
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Moneda
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="rb-input text-sm"
            >
              <option value="PEN">PEN (S/)</option>
              <option value="USD">USD ($)</option>
              <option value="COP">COP</option>
              <option value="MXN">MXN</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
        </div>

        {/* Frequency & Date/Days */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {tab === 'expense' ? (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  ¿Cada cuánto lo pagas?
                </label>
                <select
                  value={billFreq}
                  onChange={(e) => setBillFreq(e.target.value as BillFrequency)}
                  className="rb-input text-sm"
                >
                  <option value="monthly">Todos los meses (Mensual)</option>
                  <option value="biweekly">Cada 15 días (Quincenal)</option>
                  <option value="weekly">Todas las semanas (Semanal)</option>
                  <option value="bimonthly">Cada 2 meses</option>
                  <option value="yearly">Una vez al año (Anual)</option>
                  <option value="once">Pago único</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  Próxima fecha de cobro/pago
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rb-input text-sm"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  ¿Cada cuánto recibes este ingreso?
                </label>
                <select
                  value={incFreq}
                  onChange={(e) => setIncFreq(e.target.value as IncomeFrequency)}
                  className="rb-input text-sm"
                >
                  <option value="monthly">Mensual</option>
                  <option value="biweekly">Quincenal (2 veces/mes)</option>
                  <option value="weekly">Semanal</option>
                  <option value="yearly">Anual / Gratificación</option>
                  <option value="irregular">Variable</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  Día(s) de pago (31 = fin de mes)
                </label>
                <input
                  type="text"
                  value={payDays}
                  onChange={(e) => setPayDays(e.target.value)}
                  placeholder="31"
                  className="rb-input text-sm"
                />
              </div>
            </>
          )}
        </div>

          {tab === 'income' && canAuto(incFreq) && (
            <label className="flex items-start gap-3 px-4 py-3 rounded-2xl cursor-pointer" style={{ background: 'var(--glass2)' }}>
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="w-5 h-5 mt-0.5 shrink-0" />
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  Agregar solo el día de pago
                </span>
                <span className="block text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                  Se suma a tu saldo sin tocar «Cobrar».
                </span>
              </span>
            </label>
          )}
        {/* Account & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {accounts.length > 1 && (
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                {tab === 'expense' ? 'Cuenta / tarjeta con la que pagas' : 'Cuenta donde depositan'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="rb-input text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Nota (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Plan familiar, débito automático..."
              className="rb-input text-sm"
            />
          </div>
        </div>

        {tab === 'expense' && (
          <div className="space-y-3 p-3.5 rounded-2xl" style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}>
            <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer" style={{ color: 'var(--ink)' }}>
              <input
                type="checkbox"
                checked={isInstallment}
                onChange={(e) => {
                  setIsInstallment(e.target.checked);
                  if (e.target.checked) setBillFreq('monthly');
                }}
                style={{ accentColor: 'var(--hanko)' }}
              />
              <span>Es una compra en cuotas (ej. MercadoLibre, tarjeta)</span>
            </label>
            {isInstallment && (
              <div className="grid grid-cols-2 gap-3 pt-1">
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
            )}
          </div>
        )}

        {tab === 'expense' && (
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
        )}

        {tab === 'expense' && (
          <label className="flex items-center gap-2.5 text-xs cursor-pointer" style={{ color: 'var(--ink2)' }}>
            <input
              type="checkbox"
              checked={logNow}
              onChange={(e) => setLogNow(e.target.checked)}
              style={{ accentColor: 'var(--hanko)' }}
            />
            <span>Registrar también como pagado hoy y descontar de mi cuenta</span>
          </label>
        )}

        <button type="submit" className="rb-btn w-full h-11 text-sm">
          <Repeat className="w-4 h-4" />
          {tab === 'expense' ? 'Guardar Gasto Fijo / Suscripción' : 'Guardar Ingreso Recurrente'}
        </button>
      </form>
    </Modal>
  );
};
