import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { RaybPart } from '../services/rayb';
import { formatMoney, formatShortDate } from '../utils/format';
import { leftToExchange } from '../utils/exchange';
import { raybPending } from '../utils/raybAuto';
import { Transaction } from '../types';
import { ExchangeModal } from './ExchangeModal';

/** Tu parte de Ray-B: lo que puedes retirar. Lo retirado se suma solo; aquí queda solo lo que hay que confirmar. */
export const DashboardExtra: React.FC = () => {
  const { data, raybParts: parts, raybFailed, addRayb, updateSettings, notify } = useFinance();
  const [exchange, setExchange] = useState<Transaction | null>(null);
  const { privacyMode } = data.settings;

  if (!parts) {
    return raybFailed ? (
      <p className="text-sm" style={{ color: 'var(--ink2)' }}>
        No se pudo consultar tu parte de Ray-B. Se reintenta solo.
      </p>
    ) : null;
  }

  const toMove = raybPending(parts, data);
  const dollars = data.transactions.filter((t) => t.id.startsWith('rayb_') && leftToExchange(t, data) > 0);
  const totals = (st: RaybPart['st']) =>
    (['USD', 'PEN'] as const)
      .map((cur) => [cur, parts.filter((p) => p.st === st && p.cur === cur).reduce((s, p) => s + p.a, 0)] as const)
      .filter(([, n]) => n > 0)
      .map(([cur, n]) => formatMoney(n, cur, privacyMode))
      .join(' + ');
  const ready = totals('listo');
  const waiting = totals('porcobrar');
  if (!toMove.length && !ready && !waiting && !dollars.length) return null;

  const move = (p: RaybPart) => {
    addRayb(p);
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
            {toMove.map((p) => (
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
                  + {formatMoney(p.a, p.cur, privacyMode)}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => move(p)} className="rb-btn h-10 px-4 text-sm">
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
      {dollars.length > 0 && (
        <>
          <p className="text-sm font-semibold mt-5 mb-2" style={{ color: 'var(--ink2)' }}>
            Dólares que aún no cambias
          </p>
          <ul>
            {dollars.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" style={{ borderTop: '1px solid var(--line)' }}>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-bold break-words" style={{ color: 'var(--ink)' }}>
                    {t.description.replace('Ray-B: ', '')}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                    {formatShortDate(t.date)}
                  </p>
                </div>
                <p className="font-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
                  {formatMoney(leftToExchange(t, data), t.currency, privacyMode)}
                </p>
                <button onClick={() => setExchange(t)} className="rb-btn-ghost h-10 px-4 text-sm">
                  Cambiar a soles
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {exchange && <ExchangeModal tx={exchange} onClose={() => setExchange(null)} />}
    </section>
  );
};
