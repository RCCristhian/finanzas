import React, { useEffect, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { Bill } from '../types';
import { convertCurrency, CURRENCY_META, formatMoney, getTodayISO } from '../utils/format';
import { Modal } from './Modal';

interface PayBillModalProps {
  bill: Bill | null;
  onClose: () => void;
}

export const PayBillModal: React.FC<PayBillModalProps> = ({ bill, onClose }) => {
  const { data, accounts, payBill } = useFinance();
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(getTodayISO());

  useEffect(() => {
    if (!bill) return;
    const known = accounts.some((a) => a.id === bill.accountId);
    setAmount(String(bill.amount));
    setAccountId(known ? bill.accountId : accounts[0]?.id || '');
    setDate(getTodayISO());
    // Solo se rellena al abrir: una sincronización no debe borrar lo que se está escribiendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.id]);

  const num = parseFloat(amount);
  const account = accounts.find((a) => a.id === accountId);
  const converts = bill && account && account.currency !== bill.currency && num > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bill || !num || num <= 0 || !accountId) return;
    payBill(bill.id, num, accountId, date);
    onClose();
  };

  return (
    <Modal
      open={!!bill}
      onClose={onClose}
      title={`Pagar ${bill?.name || ''}`}
      subtitle="Se registra como gasto y se descuenta de tu cuenta"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="pay-amount" className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
            Monto pagado ({bill ? CURRENCY_META[bill.currency].symbol : ''})
          </label>
          <input
            id="pay-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="rb-input font-num text-xl font-extrabold py-3"
          />
          {converts && (
            <p className="text-xs mt-1.5" style={{ color: 'var(--ink2)' }}>
              Se descontarán{' '}
              {formatMoney(convertCurrency(num, bill.currency, account.currency, data.settings), account.currency)} de{' '}
              {account.name}
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {accounts.length > 1 && (
            <div>
              <label htmlFor="pay-account" className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
                Cuenta de pago
              </label>
              <select id="pay-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="rb-input text-sm">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="pay-date" className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Fecha
            </label>
            <input id="pay-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="rb-input text-sm" />
          </div>
        </div>
        <button type="submit" className="rb-btn w-full h-11 text-sm">
          Confirmar pago
        </button>
      </form>
    </Modal>
  );
};
