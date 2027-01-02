import React from 'react';
import { useFinance } from '../context/FinanceContext';
import type { RaybPart } from '../services/rayb';
import { formatMoney, formatShortDate } from '../utils/format';
import { raybPending, raybTx } from '../utils/raybAuto';
import { useToday } from '../utils/today';

/** Tu parte de Ray-B: lo que puedes retirar. Lo retirado se suma solo; aquí queda solo lo que hay que confirmar. */
export const DashboardExtra: React.FC = () => {
  const { data, raybParts: parts, raybFailed, addTransaction, updateSettings, notify } = useFinance();
  const today = useToday();
  const { privacyMode } = data.settings;

  if (!parts) {
    return raybFailed ? (
      <p className="text-sm" style={{ color: 'var(--ink2)' }}>
        No se pudo consultar tu parte de Ray-B. Se reintenta solo.
      </p>
    ) : null;
  }

  const toMove = raybPending(parts, data).flatMap((p) => {
    const tx = raybTx(p, data, today);
    return tx ? [{ p, tx }] : [];
  });
  const totals = (st: RaybPart['st']) =>
    (['USD', 'PEN'] as const)
      .map((cur) => [cur, parts.filter((p) => p.st === st && p.cur === cur).reduce((s, p) => s + p.a, 0)] as const)
      .filter(([, n]) => n > 0)
      .map(([cur, n]) => formatMoney(n, cur, privacyMode))
      .join(' + ');
  const ready = totals('listo');
  const waiting = totals('porcobrar');
  if (!toMove.length && !ready && !waiting) return null;

  const move = (tx: (typeof toMove)[number]['tx']) => {
    addTransaction(tx);
    notify('Tu parte de Ray-B se sumó a tus finanzas');
  };

  return (
    <section className="rb-box p-5 sm:p-7" data-rayb>
      <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>
        Tu parte de Ray-B
      </h2>
      <dl className="flex flex-wrap gap-x-10 gap-y-3 mt-3">
        <div>
          <dt className="text-sm" style={{ color: 'var(--ink2)' }}>
            Puedes retirar
          </dt>
          <dd className="font-num text-2xl font-extrabold" style={{ color: ready ? 'var(--ok)' : 'var(--ink)' }}>
            {ready || formatMoney(0, 'USD', privacyMode)}
          </dd>
        </div>
        {waiting && (
          <div>
            <dt className="text-sm" style={{ color: 'var(--ink2)' }}>
              Cuando el cliente pague
            </dt>
            <dd className="font-num text-2xl font-extrabold" style={{ color: 'var(--ink)' }}>
              {waiting}
            </dd>
          </div>
        )}
      </dl>
      {toMove.length > 0 ? (
        <>
          <p className="text-sm font-semibold mt-5" style={{ color: 'var(--ink2)' }}>
            ¿Ya habías anotado este retiro?
          </p>
          <ul>
            {toMove.map(({ p, tx }) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" style={{ borderTop: '1px solid var(--line)' }}>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-bold break-words" style={{ color: 'var(--ink)' }}>
                    {p.t}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                    {p.k}, {formatShortDate(p.date)}
                  </p>
                </div>
                <p className="font-num text-base font-extrabold" style={{ color: 'var(--ok)' }}>
                  + {formatMoney(tx.amount, tx.currency, privacyMode)}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => move(tx)} className="rb-btn h-10 px-4 text-sm">
                    No, sumarlo
                  </button>
                  <button
                    onClick={() => updateSettings({ raybSkip: [...(data.settings.raybSkip || []), p.id] })}
                    className="rb-btn-ghost h-10 px-4 text-sm"
                  >
                    Sí, ya está
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        ready && (
          <p className="text-sm mt-3" style={{ color: 'var(--ink2)' }}>
            Cuando marques «Ya retiró» en Ray-B, se sumará solo a tus finanzas.
          </p>
        )
      )}
    </section>
  );
};
