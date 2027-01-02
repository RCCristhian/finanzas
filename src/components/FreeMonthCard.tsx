import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { NavTab } from '../types';
import { formatMoney, formatMonthLabel, formatShortDate } from '../utils/format';
import { freeOfMonth } from '../utils/free';
import { useToday } from '../utils/today';

/** Lo que queda libre del mes cuando ya cobraste y pagaste lo fijo, con la cuenta a la vista. */
export const FreeMonthCard: React.FC<{ month: string; onNavigate: (tab: NavTab) => void }> = ({ month, onNavigate }) => {
  const { data } = useFinance();
  const today = useToday();
  const { primaryCurrency, privacyMode } = data.settings;
  if (month < today.slice(0, 7)) return null; // un mes pasado ya no tiene nada por cobrar
  const f = freeOfMonth(data, month, today);
  const income = f.got + f.coming;
  const spent = f.fixed.subs + f.fixed.fixed + f.fixed.cuotas + f.other;
  if (!income && !spent) return null;
  const money = (n: number) => formatMoney(n, primaryCurrency, privacyMode);
  const name = formatMonthLabel(month).split(' ')[0].toLowerCase();

  const rows = [
    { label: 'Ingresos', note: f.coming ? (f.got ? `${money(f.coming)} por cobrar` : 'por cobrar') : 'ya cobrado', value: income, color: 'var(--ok)', plus: true },
    { label: 'Suscripciones', value: f.fixed.subs, color: 'var(--violet)' },
    { label: 'Gastos fijos', value: f.fixed.fixed, color: 'var(--warn)' },
    { label: 'Cuotas', value: f.fixed.cuotas, color: 'var(--blue)' },
    { label: 'Otros gastos', note: 'ya hechos', value: f.other, color: 'var(--ink3)' },
  ].filter((r) => r.plus || r.value > 0);

  return (
    <div className="rb-box p-5 sm:p-7 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:items-center" data-free>
      <div>
        <h2 className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>
          {f.free < 0 ? `En ${name} te faltaría` : `Te queda libre en ${name}`}
        </h2>
        <p
          className="font-num text-[40px] sm:text-[56px] leading-none font-extrabold mt-2.5"
          style={{ color: f.free < 0 ? 'var(--bad)' : 'var(--ok)' }}
        >
          {money(Math.abs(f.free))}
        </p>
        {income > 0 ? (
          <p className="text-sm mt-3" style={{ color: 'var(--ink2)' }}>
            {f.nextPay ? `Cuando cobres el ${formatShortDate(f.nextPay.date)} y pagues todo lo del mes` : 'Después de pagar todo lo del mes'}
          </p>
        ) : (
          <button onClick={() => onNavigate('incomes')} className="rb-btn-ghost mt-4">
            Anotar mi sueldo
          </button>
        )}
      </div>
      <dl>
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline gap-2.5 py-2.5" style={{ borderTop: r.plus ? 0 : '1px solid var(--line)' }}>
            <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: r.color }} />
            <dt className="text-sm font-semibold flex-1 min-w-0" style={{ color: 'var(--ink)' }}>
              {r.label}
              {r.note && (
                <span className="font-normal text-xs ml-2" style={{ color: 'var(--ink2)' }}>
                  {r.note}
                </span>
              )}
            </dt>
            <dd className="font-num text-base font-extrabold shrink-0" style={{ color: r.plus ? 'var(--ok)' : 'var(--ink)' }}>
              {r.plus ? '+' : '−'} {money(r.value)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
