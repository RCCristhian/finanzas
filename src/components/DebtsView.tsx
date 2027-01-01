import React, { useState, useMemo } from 'react';
import { Plus, HandCoins, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Currency, Debt, DebtDirection } from '../types';
import { convertCurrency, formatFullDate, formatMoney, getTodayISO } from '../utils/format';

export const DebtsView: React.FC = () => {
  const { data, accounts, saveDebt, deleteDebt, recordDebtPayment } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;

  const [tab, setTab] = useState<DebtDirection>('i_owe');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);

  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payAcc, setPayAcc] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payNote, setPayNote] = useState('');
  const [createTx, setCreateTx] = useState(true);

  const [direction, setDirection] = useState<DebtDirection>('i_owe');
  const [name, setName] = useState('');
  const [personOrEntity, setPersonOrEntity] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('0');
  const [currency, setCurrency] = useState<Currency>(primaryCurrency);
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setDirection(tab);
    setName('');
    setPersonOrEntity('');
    setTotalAmount('');
    setPaidAmount('0');
    setCurrency(primaryCurrency);
    setMonthlyInstallment('');
    setDueDate('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (d: Debt) => {
    setEditing(d);
    setDirection(d.direction);
    setName(d.name);
    setPersonOrEntity(d.personOrEntity);
    setTotalAmount(String(d.totalAmount));
    setPaidAmount(String(d.paidAmount));
    setCurrency(d.currency);
    setMonthlyInstallment(d.monthlyInstallment ? String(d.monthlyInstallment) : '');
    setDueDate(d.dueDate || '');
    setNotes(d.notes || '');
    setModalOpen(true);
  };

  const openPayment = (d: Debt) => {
    setPayingDebt(d);
    const remaining = Math.max(0, d.totalAmount - d.paidAmount);
    setPayAmt(String(d.monthlyInstallment && d.monthlyInstallment < remaining ? d.monthlyInstallment : remaining));
    setPayAcc(accounts[0]?.id || '');
    setPayDate(getTodayISO());
    setPayNote('');
    setCreateTx(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(totalAmount);
    if (!name.trim() || !total || total <= 0) return;
    saveDebt({
      id: editing?.id,
      direction,
      name: name.trim(),
      personOrEntity: personOrEntity.trim() || 'Sin especificar',
      totalAmount: total,
      paidAmount: Math.min(total, parseFloat(paidAmount) || 0),
      currency,
      monthlyInstallment: parseFloat(monthlyInstallment) || undefined,
      dueDate: dueDate || undefined,
      notes: notes.trim() || undefined,
      payments: editing?.payments || [],
    });
    setModalOpen(false);
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    const amt = parseFloat(payAmt);
    if (!amt || amt <= 0) return;
    recordDebtPayment(payingDebt.id, amt, payAcc, payDate, payNote.trim() || undefined, createTx);
    setPayingDebt(null);
  };

  const iOweTotal = useMemo(
    () =>
      data.debts
        .filter((d) => d.direction === 'i_owe')
        .reduce(
          (s, d) =>
            s + convertCurrency(Math.max(0, d.totalAmount - d.paidAmount), d.currency, primaryCurrency, data.settings),
          0
        ),
    [data.debts, primaryCurrency, data.settings]
  );

  const owedToMeTotal = useMemo(
    () =>
      data.debts
        .filter((d) => d.direction === 'owed_to_me')
        .reduce(
          (s, d) =>
            s + convertCurrency(Math.max(0, d.totalAmount - d.paidAmount), d.currency, primaryCurrency, data.settings),
          0
        ),
    [data.debts, primaryCurrency, data.settings]
  );

  const list = data.debts.filter((d) => d.direction === tab);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs" style={{ color: 'var(--ink3)' }}>
          Control exacto de préstamos, cuotas bancarias y dinero que te deben
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Nuevo Registro
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          onClick={() => setTab('i_owe')}
          className={`${tab === 'i_owe' ? 'rb-card-hi' : 'rb-card'} text-left`}
        >
          <p className="text-xs font-medium" style={{ color: tab === 'i_owe' ? 'rgba(255,255,255,0.82)' : 'var(--ink2)' }}>
            Lo que Debo
          </p>
          <p
            className="font-num text-xl sm:text-2xl font-extrabold mt-2"
            style={{ color: tab === 'i_owe' ? '#fff' : 'var(--bad)' }}
          >
            {formatMoney(iOweTotal, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: tab === 'i_owe' ? 'rgba(255,255,255,0.75)' : 'var(--ink3)' }}>
            {data.debts.filter((d) => d.direction === 'i_owe').length} registros
          </p>
        </button>

        <button
          onClick={() => setTab('owed_to_me')}
          className={`${tab === 'owed_to_me' ? 'rb-card-hi' : 'rb-card'} text-left`}
        >
          <p
            className="text-xs font-medium"
            style={{ color: tab === 'owed_to_me' ? 'rgba(255,255,255,0.82)' : 'var(--ink2)' }}
          >
            Me Deben (Por Cobrar)
          </p>
          <p
            className="font-num text-xl sm:text-2xl font-extrabold mt-2"
            style={{ color: tab === 'owed_to_me' ? '#fff' : 'var(--ok)' }}
          >
            {formatMoney(owedToMeTotal, primaryCurrency, privacyMode)}
          </p>
          <p className="text-xs mt-1" style={{ color: tab === 'owed_to_me' ? 'rgba(255,255,255,0.75)' : 'var(--ink3)' }}>
            {data.debts.filter((d) => d.direction === 'owed_to_me').length} registros
          </p>
        </button>
      </div>

      {list.length === 0 ? (
        <div className="rb-box p-12 text-center" style={{ color: 'var(--ink3)' }}>
          <HandCoins className="w-9 h-9 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            {tab === 'i_owe' ? 'Sin deudas registradas' : 'Sin préstamos por cobrar'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {list.map((d) => {
            const remaining = Math.max(0, d.totalAmount - d.paidAmount);
            const pct = d.totalAmount > 0 ? Math.round((d.paidAmount / d.totalAmount) * 100) : 100;
            const settled = remaining <= 0.01;
            return (
              <div key={d.id} className="rb-box p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold" style={{ color: 'var(--ink)' }}>
                        {d.name}
                      </h4>
                      {settled && <span className="rb-tag rb-tag-ok">SALDADO</span>}
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--ink3)' }}>
                      {d.personOrEntity}
                      {d.dueDate ? ` · Límite: ${formatFullDate(d.dueDate)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(d)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--ink3)' }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`¿Eliminar "${d.name}"?`)) deleteDebt(d.id);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      style={{ color: 'var(--bad)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span style={{ color: 'var(--ink3)' }}>Avance ({pct}%)</span>
                    <span className="font-num font-bold" style={{ color: 'var(--ink)' }}>
                      Falta: {formatMoney(remaining, d.currency, privacyMode)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        background: d.direction === 'i_owe' ? 'var(--hanko-hi)' : 'var(--ok)',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-num mt-1.5" style={{ color: 'var(--ink3)' }}>
                    <span>
                      {d.direction === 'i_owe' ? 'Pagado' : 'Cobrado'}:{' '}
                      {formatMoney(d.paidAmount, d.currency, privacyMode)}
                    </span>
                    <span>Total: {formatMoney(d.totalAmount, d.currency, privacyMode)}</span>
                  </div>
                </div>

                {d.notes && (
                  <p className="text-xs px-3 py-2 rounded-xl" style={{ background: 'var(--glass2)', color: 'var(--ink2)' }}>
                    {d.notes}
                  </p>
                )}

                {!settled && (
                  <div className="pt-2 flex items-center justify-between" style={{ borderTop: '1px solid var(--line)' }}>
                    <span className="text-xs" style={{ color: 'var(--ink3)' }}>
                      {d.monthlyInstallment
                        ? `Cuota: ${formatMoney(d.monthlyInstallment, d.currency, privacyMode)}`
                        : ''}
                    </span>
                    <button onClick={() => openPayment(d)} className="rb-btn h-9 px-3.5 text-xs">
                      <CheckCircle2 className="w-4 h-4" />
                      {d.direction === 'i_owe' ? 'Registrar Abono' : 'Registrar Cobro'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Deuda / Préstamo' : 'Nuevo Registro'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full" style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}>
            <button
              type="button"
              onClick={() => setDirection('i_owe')}
              className="py-2 rounded-full text-xs font-bold"
              style={direction === 'i_owe' ? { background: 'var(--hanko)', color: '#fff' } : { color: 'var(--ink2)' }}
            >
              Yo Debo
            </button>
            <button
              type="button"
              onClick={() => setDirection('owed_to_me')}
              className="py-2 rounded-full text-xs font-bold"
              style={direction === 'owed_to_me' ? { background: 'var(--ok)', color: '#121311' } : { color: 'var(--ink2)' }}
            >
              Me Deben
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Concepto</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="rb-input text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Banco o Persona</label>
              <input type="text" required value={personOrEntity} onChange={(e) => setPersonOrEntity(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Total</label>
              <input type="number" step="0.01" min="0.01" required value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} className="rb-input font-num font-bold text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Pagado</label>
              <input type="number" step="0.01" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="rb-input font-num text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Moneda</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className="rb-input text-sm">
                <option value="PEN">PEN</option>
                <option value="USD">USD</option>
                <option value="COP">COP</option>
                <option value="MXN">MXN</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Cuota mensual</label>
              <input type="number" step="0.01" value={monthlyInstallment} onChange={(e) => setMonthlyInstallment(e.target.value)} className="rb-input font-num text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Fecha límite</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Notas</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="rb-input text-sm" />
          </div>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            {editing ? 'Guardar Cambios' : 'Guardar Registro'}
          </button>
        </form>
      </Modal>

      <Modal
        open={!!payingDebt}
        onClose={() => setPayingDebt(null)}
        title={payingDebt?.direction === 'i_owe' ? `Abono: ${payingDebt?.name}` : `Cobro: ${payingDebt?.name}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Monto</label>
            <input type="number" step="0.01" min="0.01" required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} className="rb-input font-num text-xl font-extrabold py-3" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {accounts.length > 1 && (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Cuenta</label>
                <select value={payAcc} onChange={(e) => setPayAcc(e.target.value)} className="rb-input text-sm">
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Fecha</label>
              <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="rb-input text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>Nota</label>
            <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="rb-input text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--ink2)' }}>
            <input type="checkbox" checked={createTx} onChange={(e) => setCreateTx(e.target.checked)} style={{ accentColor: 'var(--hanko)' }} />
            Registrar automáticamente en Movimientos y actualizar cuenta
          </label>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Confirmar
          </button>
        </form>
      </Modal>
    </div>
  );
};
