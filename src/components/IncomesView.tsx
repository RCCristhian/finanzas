import React, { useState, useMemo } from 'react';
import { Plus, Briefcase, CheckCircle2, Pencil, Trash2, Calendar } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, IncomeFrequency, IncomeSource } from '../types';
import { convertCurrency, formatFullDate, formatMoney, formatShortDate, getTodayISO } from '../utils/format';
import { addDays, canAuto, nextPayDate, payDaysLabel } from '../utils/salary';

const INCOME_FREQ_LABELS: Record<IncomeFrequency, string> = {
  monthly: 'Mensual',
  biweekly: 'Quincenal (2 pagos/mes)',
  weekly: 'Semanal (4 pagos/mes)',
  yearly: 'Anual / Gratificación',
  irregular: 'Variable / Eventual',
};

function monthlyEstimate(src: IncomeSource): number {
  if (!src.active) return 0;
  if (src.frequency === 'monthly') return src.amount;
  if (src.frequency === 'biweekly') return src.amount * 2;
  if (src.frequency === 'weekly') return src.amount * 4;
  if (src.frequency === 'yearly') return src.amount / 12;
  return src.amount;
}

interface IncomesViewProps {
  selectedMonth: string;
}

export const IncomesView: React.FC<IncomesViewProps> = ({ selectedMonth }) => {
  const { data, accounts, saveIncomeSource, deleteIncomeSource, receiveIncomeSource } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeSource | null>(null);
  const [collecting, setCollecting] = useState<IncomeSource | null>(null);
  const [collectAmt, setCollectAmt] = useState('');
  const [collectAcc, setCollectAcc] = useState('');
  const [collectDate, setCollectDate] = useState(getTodayISO());

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [categoryId, setCategoryId] = useState('cat_salary');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [frequency, setFrequency] = useState<IncomeFrequency>('monthly');
  const [payDaysText, setPayDaysText] = useState('31');
  const [notes, setNotes] = useState('');
  const [auto, setAuto] = useState(true);

  const incomeCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'income' && !c.hidden),
    [data.categories]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setCurrency(primaryCurrency);
    setCategoryId(incomeCategories[0]?.id || 'cat_salary');
    setAccountId(accounts.find((a) => a.type === 'bank')?.id || accounts[0]?.id || '');
    setFrequency('monthly');
    setPayDaysText('31');
    setNotes('');
    setAuto(true);
    setModalOpen(true);
  };

  const openEdit = (src: IncomeSource) => {
    setEditing(src);
    setName(src.name);
    setAmount(String(src.amount));
    setCurrency(src.currency);
    setCategoryId(src.categoryId);
    setAccountId(src.accountId);
    setFrequency(src.frequency);
    setPayDaysText(src.payDays.join(', '));
    setNotes(src.notes || '');
    setAuto(Boolean(src.autoFrom));
    setModalOpen(true);
  };

  const openCollect = (src: IncomeSource) => {
    setCollecting(src);
    setCollectAmt(String(src.amount));
    setCollectAcc(src.accountId || accounts[0]?.id || '');
    setCollectDate(getTodayISO());
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!name.trim() || !num || num <= 0) return;
    const days = payDaysText
      .split(/[,\s]+/)
      .map((s) => parseInt(s, 10))
      .filter((n) => !isNaN(n) && n >= 1 && n <= 31);

    saveIncomeSource({
      id: editing?.id,
      name: name.trim(),
      amount: num,
      currency,
      categoryId,
      accountId,
      frequency,
      payDays: days.length ? days : [31],
      active: editing?.active ?? true,
      notes: notes.trim() || undefined,
      lastReceivedDate: editing?.lastReceivedDate,
      // Cuenta desde hoy: lo anterior no se agrega
      autoFrom: auto && canAuto(frequency) ? editing?.autoFrom || addDays(getTodayISO(), -1) : undefined,
    });
    setModalOpen(false);
  };

  const handleConfirmCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collecting) return;
    const num = parseFloat(collectAmt);
    if (!num || num <= 0) return;
    receiveIncomeSource(collecting.id, num, collectAcc, collectDate);
    setCollecting(null);
  };

  const expectedMonthly = data.incomeSources.reduce(
    (sum, s) => sum + convertCurrency(monthlyEstimate(s), s.currency, primaryCurrency, data.settings),
    0
  );

  const actualReceivedMonth = data.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(selectedMonth))
    .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, primaryCurrency, data.settings), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Sueldo mensual, quincenas, bonos, gratificaciones o ingresos por proyectos
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nueva Fuente de Ingreso
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rb-card-hi">
          <p className="text-xs font-medium text-white/80">Proyección Mensual</p>
          <p className="font-num text-2xl font-extrabold text-white mt-2">
            {formatMoney(expectedMonthly, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-white/75 mt-1">Según tus fuentes configuradas</p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Cobrado Este Mes
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--ok)' }}>
            {formatMoney(actualReceivedMonth, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            {expectedMonthly > 0
              ? `${Math.round((actualReceivedMonth / expectedMonthly) * 100)}% de lo proyectado`
              : 'Registra tus cobros'}
          </p>
        </div>
        <div className="rb-card">
          <p className="text-xs font-medium" style={{ color: 'var(--ink2)' }}>
            Pendiente por Cobrar
          </p>
          <p className="font-num text-2xl font-extrabold mt-2" style={{ color: 'var(--blue)' }}>
            {formatMoney(Math.max(0, expectedMonthly - actualReceivedMonth), primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--ink3)' }}>
            Diferencia contra proyección
          </p>
        </div>
      </div>

      {data.incomeSources.length === 0 ? (
        <div className="rb-box p-12 text-center" style={{ color: 'var(--ink3)' }}>
          <Briefcase className="w-9 h-9 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            Configura tu sueldo o fuentes de ingreso
          </p>
          <p className="text-xs mt-1">
            Guarda aquí tu sueldo mensual o quincenal para registrar cada cobro en 1 clic.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {data.incomeSources.map((src) => {
            const cat = data.categories.find((c) => c.id === src.categoryId);
            const acc = accounts.find((a) => a.id === src.accountId);
            return (
              <div key={src.id} className="rb-box p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0"
                    style={{ background: 'var(--ok-bg)' }}
                  >
                    {cat?.icon || '💼'}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold truncate" style={{ color: 'var(--ink)' }}>
                      {src.name}
                    </h4>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                      {INCOME_FREQ_LABELS[src.frequency]} · {payDaysLabel(src.payDays)}
                    </p>
                  </div>
                </div>

                {canAuto(src.frequency) && (
                  <label className="flex items-center gap-3 min-h-[44px] px-3 rounded-xl cursor-pointer" style={{ background: 'var(--glass2)' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(src.autoFrom)}
                      onChange={(e) => saveIncomeSource({ ...src, autoFrom: e.target.checked ? addDays(getTodayISO(), -1) : undefined })}
                      className="w-5 h-5 shrink-0"
                    />
                    <span className="text-xs font-semibold" style={{ color: 'var(--ink2)' }}>
                      {src.autoFrom
                        ? `Se agrega solo. Próximo: ${formatShortDate(nextPayDate(src, addDays(src.autoFrom, 1)) || '')}`
                        : 'Agregar solo el día de pago'}
                    </span>
                  </label>
                )}

                {src.notes && (
                  <p className="text-xs px-3 py-2 rounded-xl" style={{ background: 'var(--glass2)', color: 'var(--ink2)' }}>
                    {src.notes}
                  </p>
                )}

                <div className="flex items-center justify-between pt-3" style={{ borderTop: '1px solid var(--line)' }}>
                  <div>
                    <p className="font-num text-lg font-extrabold" style={{ color: 'var(--ok)' }}>
                      {formatMoney(src.amount, src.currency, privacyMode)}
                    </p>
                    <p className="text-[11px] flex items-center gap-1" style={{ color: 'var(--ink3)' }}>
                      <Calendar className="w-3 h-3" />
                      {src.lastReceivedDate
                        ? `Último cobro: ${formatFullDate(src.lastReceivedDate)}`
                        : `Deposita en: ${acc?.name || 'Sin cuenta'}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(src)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--ink3)' }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${src.name}"?`)) deleteIncomeSource(src.id);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--bad)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => openCollect(src)} className="rb-btn h-9 px-3.5 text-xs">
                      <CheckCircle2 className="w-4 h-4" /> Cobrar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Fuente de Ingreso' : 'Nueva Fuente de Ingreso'}
        subtitle="Sueldo, quincena, bono, freelance, alquileres o ventas"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Nombre
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Sueldo Neto Empresa, Quincena, Freelance..."
              className="rb-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Monto por pago
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Frecuencia
              </label>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as IncomeFrequency)} className="rb-input text-sm">
                {Object.entries(INCOME_FREQ_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Día(s) de pago (31 = fin de mes)
              </label>
              <input type="text" value={payDaysText} onChange={(e) => setPayDaysText(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Categoría
              </label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="rb-input text-sm">
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            {accounts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  Cuenta destino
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
          {canAuto(frequency) && (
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
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Notas (opcional)
            </label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="rb-input text-sm" />
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            {editing ? 'Guardar Cambios' : 'Guardar Fuente de Ingreso'}
          </button>
        </form>
      </Modal>

      <Modal
        open={!!collecting}
        onClose={() => setCollecting(null)}
        title={`Registrar cobro: ${collecting?.name || ''}`}
        subtitle="Se sumará automáticamente a tu cuenta y a tus movimientos"
      >
        <form onSubmit={handleConfirmCollect} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Monto recibido
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={collectAmt}
              onChange={(e) => setCollectAmt(e.target.value)}
              className="rb-input font-num text-xl font-extrabold py-3"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {accounts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                  Cuenta destino
                </label>
                <select value={collectAcc} onChange={(e) => setCollectAcc(e.target.value)} className="rb-input text-sm">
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
                Fecha
              </label>
              <input type="date" required value={collectDate} onChange={(e) => setCollectDate(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Confirmar Cobro
          </button>
        </form>
      </Modal>
    </div>
  );
};
