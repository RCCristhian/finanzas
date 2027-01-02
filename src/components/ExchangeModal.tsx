import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { Transaction } from '../types';
import { exchangeTargets, exchangeTx, leftToExchange } from '../utils/exchange';
import { formatMoney } from '../utils/format';
import { useToday } from '../utils/today';
import { Modal } from './Modal';

const read = (v: string) => parseFloat(v.replace(',', '.')) || 0;

/** Cambiar a soles un ingreso en dólares: cuánto, a qué tasa y a qué cuenta entra. */
export const ExchangeModal: React.FC<{ tx: Transaction; onClose: () => void }> = ({ tx, onClose }) => {
  const { data, accounts, addTransaction, notify } = useFinance();
  const today = useToday();
  const { primaryCurrency, ratesPerUsd } = data.settings;
  const left = leftToExchange(tx, data);
  const inUse = new Set(accounts.map((a) => a.id));
  const targets = exchangeTargets(data).filter((a, i) => i === 0 || inUse.has(a.id));
  const [amount, setAmount] = useState(String(left));
  const [rate, setRate] = useState(String(Math.round((ratesPerUsd[primaryCurrency] / ratesPerUsd[tx.currency]) * 1000) / 1000));
  const [target, setTarget] = useState(targets[0]?.id || '');
  const [date, setDate] = useState(today);
  const n = read(amount);
  const r = read(rate);
  const tooMuch = n > left + 0.001;
  const valid = n > 0 && r > 0 && !tooMuch && !!target && !!date;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    addTransaction(exchangeTx(tx, n, r, target, date));
    notify(`Cambiaste ${formatMoney(n, tx.currency)} a ${formatMoney(n * r, primaryCurrency)}`);
    onClose();
  };
  const label = (text: string) => (
    <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>{text}</span>
  );

  return (
    <Modal open onClose={onClose} title="Cambiar a soles" subtitle={tx.description}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            {label('Cuánto cambias')}
            <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="rb-input text-base" />
          </label>
          <label className="block">
            {label('Tasa de cambio')}
            <input type="number" inputMode="decimal" min="0.0001" step="any" required autoFocus value={rate} onChange={(e) => setRate(e.target.value)} className="rb-input text-base" />
          </label>
        </div>
        <p className="text-xs" style={{ color: tooMuch ? 'var(--bad)' : 'var(--ink2)' }}>
          {tooMuch ? 'Es más de lo que queda' : 'Te quedan'}: {formatMoney(left, tx.currency)}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {targets.length > 1 && (
            <label className="block">
              {label('Entra a')}
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="rb-input text-base">
                {targets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
          <label className="block">
            {label('Fecha')}
            <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className="rb-input text-base" />
          </label>
        </div>
        <div className="flex items-baseline justify-between gap-3 pt-4" style={{ borderTop: '1px solid var(--line)' }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>Recibes</span>
          <span className="font-num text-2xl font-extrabold" style={{ color: 'var(--ok)' }}>{formatMoney(valid ? n * r : 0, primaryCurrency)}</span>
        </div>
        <button type="submit" disabled={!valid} className="rb-btn w-full h-12 text-base disabled:opacity-50">Cambiar</button>
      </form>
    </Modal>
  );
};
