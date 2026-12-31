import React, { useState, useMemo } from 'react';
import { Plus, Briefcase, CheckCircle2, Pencil, Trash2, Calendar } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, IncomeFrequency, IncomeSource } from '../types';
import { convertCurrency, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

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
  const { data, saveIncomeSource, deleteIncomeSource, receiveIncomeSource } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeSource | null>(null);
  const [collecting, setCollecting] = useState<IncomeSource | null>(null);
  const [collectAmt, setCollectAmt] = useState('');
  const [collectAcc, setCollectAcc] = useState('');
  const [collectDate, setCollectDate] = useState(getTodayISO());

  // Form
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [categoryId, setCategoryId] = useState('cat_salary');
  const [accountId, setAccountId] = useState(data.accounts[0]?.id || '');
  const [frequency, setFrequency] = useState<IncomeFrequency>('monthly');
  const [payDaysText, setPayDaysText] = useState('30');
  const [notes, setNotes] = useState('');

  const incomeCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'income'),
    [data.categories]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setAmount('');
    setCurrency(primaryCurrency);
    setCategoryId(incomeCategories[0]?.id || 'cat_salary');
    setAccountId(data.accounts.find((a) => a.type === 'bank')?.id || data.accounts[0]?.id || '');
    setFrequency('monthly');
    setPayDaysText('30');
    setNotes('');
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
    setModalOpen(true);
  };

  const openCollect = (src: IncomeSource) => {
    setCollecting(src);
    setCollectAmt(String(src.amount));
    setCollectAcc(src.accountId || data.accounts[0]?.id || '');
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
      payDays: days.length ? days : [30],
      active: editing?.active ?? true,
      notes: notes.trim() || undefined,
      lastReceivedDate: editing?.lastReceivedDate,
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
    (sum, s) =>
      sum + convertCurrency(monthlyEstimate(s), s.currency, primaryCurrency, data.settings),
    0
  );

  const actualReceivedMonth = data.transactions
    .filter((t) => t.type === 'income' && t.date.startsWith(selectedMonth))
    .reduce(
      (sum, t) => sum + convertCurrency(t.amount, t.currency, primaryCurrency, data.settings),
      0
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Sueldos e Ingresos Fijos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configura tu sueldo, quincenas, bonos, gratificaciones o ingresos por proyectos
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
        >
          <Plus className="w-4 h-4" /> Nueva Fuente de Ingreso
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Ingreso Mensual Proyectado</p>
          <p className="text-2xl font-extrabold font-mono-num text-emerald-500 mt-1">
            {formatMoney(expectedMonthly, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Según tus fuentes configuradas</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Cobrado Este Mes</p>
          <p className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatMoney(actualReceivedMonth, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {expectedMonthly > 0
              ? `${Math.round((actualReceivedMonth / expectedMonthly) * 100)}% de lo proyectado`
              : 'Registra tus cobros'}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">Pendiente por Cobrar</p>
          <p className="text-2xl font-extrabold font-mono-num text-sky-500 mt-1">
            {formatMoney(Math.max(0, expectedMonthly - actualReceivedMonth), primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Diferencia contra proyección</p>
        </div>
      </div>

      {/* Sources list */}
      {data.incomeSources.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <Briefcase className="w-9 h-9 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Aún no configuras tu sueldo ni fuentes de ingreso
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Guarda aquí tu sueldo mensual o quincenal para registrar el cobro en 1 clic cada vez que te paguen.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {data.incomeSources.map((src) => {
            const cat = data.categories.find((c) => c.id === src.categoryId);
            const acc = data.accounts.find((a) => a.id === src.accountId);
            return (
              <div
                key={src.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/15 flex items-center justify-center text-xl shrink-0">
                      {cat?.icon || '💼'}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-white truncate">{src.name}</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {INCOME_FREQ_LABELS[src.frequency]} · Días: {src.payDays.join(', ')}
                      </p>
                    </div>
                  </div>
                </div>

                {src.notes && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-lg">
                    {src.notes}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-lg font-extrabold font-mono-num text-emerald-500">
                      {formatMoney(src.amount, src.currency, privacyMode)}
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {src.lastReceivedDate
                        ? `Último cobro: ${formatFullDate(src.lastReceivedDate)}`
                        : `Deposita en: ${acc?.name || 'Sin cuenta'}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(src)}
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${src.name}"?`)) deleteIncomeSource(src.id);
                      }}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openCollect(src)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Cobrar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Fuente de Ingreso' : 'Nueva Fuente de Ingreso'}
        subtitle="Sueldo, quincena, bono, freelance, alquileres o ventas"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Nombre</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Sueldo Neto Empresa, Quincena, Freelance..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Monto por pago</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Frecuencia</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as IncomeFrequency)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {Object.entries(INCOME_FREQ_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Día(s) de pago (ej: 15, 30)</label>
              <input
                type="text"
                value={payDaysText}
                onChange={(e) => setPayDaysText(e.target.value)}
                placeholder="15, 30"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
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
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta donde te depositan</label>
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
            <label className="block text-xs font-semibold mb-1">Notas (opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Sueldo neto descontando AFP/ONP e Impuesto 5ta"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            {editing ? 'Guardar Cambios' : 'Guardar Fuente de Ingreso'}
          </button>
        </form>
      </Modal>

      {/* Collect Income Confirmation Modal */}
      <Modal
        open={!!collecting}
        onClose={() => setCollecting(null)}
        title={`Registrar cobro: ${collecting?.name || ''}`}
        subtitle="Se sumará automáticamente a tu cuenta y aparecerá en Movimientos"
      >
        <form onSubmit={handleConfirmCollect} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Monto recibido</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={collectAmt}
              onChange={(e) => setCollectAmt(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg font-mono-num font-bold"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cuenta destino</label>
              <select
                value={collectAcc}
                onChange={(e) => setCollectAcc(e.target.value)}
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
              <label className="block text-xs font-semibold mb-1">Fecha de abono</label>
              <input
                type="date"
                required
                value={collectDate}
                onChange={(e) => setCollectDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold"
          >
            Confirmar Cobro
          </button>
        </form>
      </Modal>
    </div>
  );
};
