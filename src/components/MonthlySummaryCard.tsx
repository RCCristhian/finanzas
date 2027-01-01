import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatMoney } from '../utils/format';
import { GROUPS, MonthlySummary } from '../utils/recurring';

interface MonthlySummaryCardProps {
  summary: MonthlySummary;
  action?: React.ReactNode;
}

/** Cuánto se va cada mes: el total y sus tres partes, siempre con los mismos colores. */
export const MonthlySummaryCard: React.FC<MonthlySummaryCardProps> = ({ summary, action }) => {
  const { data } = useFinance();
  const { primaryCurrency, privacyMode } = data.settings;
  const money = (n: number) => formatMoney(n, primaryCurrency, privacyMode);
  // Los porcentajes siempre suman 100: lo que falta al redondear va a las partes con más decimales.
  const exact = GROUPS.map((g) => ({
    id: g.id,
    value: summary.total > 0 ? (summary.amount[g.id] / summary.total) * 100 : 0,
  }));
  const missing = summary.total > 0 ? 100 - exact.reduce((acc, e) => acc + Math.floor(e.value), 0) : 0;
  const roundUp = [...exact]
    .sort((x, y) => (y.value % 1) - (x.value % 1))
    .slice(0, missing)
    .map((e) => e.id);
  const pct = (id: (typeof GROUPS)[number]['id']) =>
    Math.floor(exact.find((e) => e.id === id)?.value ?? 0) + (roundUp.includes(id) ? 1 : 0);

  return (
    <div className="rb-box overflow-hidden">
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>
              Cada mes pagas en total
            </h2>
            <p className="font-num text-[40px] sm:text-[56px] leading-none font-extrabold mt-2.5" style={{ color: 'var(--ink)' }}>
              {money(summary.total)}
            </p>
          </div>
          {action}
        </div>
        <div className="flex gap-1 h-3.5 mt-6" aria-hidden="true">
          {summary.total > 0 ? (
            GROUPS.filter((g) => summary.amount[g.id] > 0).map((g) => (
              <span
                key={g.id}
                className="rb-grow-x rounded-[4px] min-w-[6px]"
                style={{ flexGrow: summary.amount[g.id], flexBasis: 0, background: g.color }}
              />
            ))
          ) : (
            <span className="flex-1 rounded-[4px]" style={{ background: 'var(--line)' }} />
          )}
        </div>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-3" style={{ borderTop: '1px solid var(--line)' }}>
        {GROUPS.map((g) => {
          const n = summary.count[g.id];
          return (
            <div key={g.id} className="rb-split px-5 sm:px-7 py-4 sm:py-5 flex sm:block items-center justify-between gap-3">
              <dt>
                <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  <span className="w-3 h-3 rounded-[4px] shrink-0" style={{ background: g.color }} />
                  {g.label}
                </span>
                <span className="block text-xs mt-1" style={{ color: 'var(--ink2)' }}>
                  {n} {n === 1 ? g.one : g.many}
                  {n > 0 && `, ${pct(g.id)}% del total`}
                </span>
              </dt>
              <dd className="font-num text-xl sm:text-[28px] font-extrabold sm:mt-3 shrink-0" style={{ color: g.color }}>
                {money(summary.amount[g.id])}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
};
