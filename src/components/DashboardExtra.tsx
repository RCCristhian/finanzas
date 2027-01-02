import React, { useEffect, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { readRaybParts, RaybPart } from '../services/rayb';
import { convertCurrency, formatMoney, formatShortDate } from '../utils/format';
import { useToday } from '../utils/today';

/** Los retiros de antes ya estaban anotados o no: solo se ofrecen los de 2027 en adelante. */
const SINCE = '2027-01-01';

/** Tu parte de Ray-B: lo que puedes retirar, y lo que ya retiraste para pasarlo aquí con un toque. */
export const DashboardExtra: React.FC = () => {
  const { data, accounts, addTransaction, updateSettings, notify } = useFinance();
  const today = useToday();
  const { primaryCurrency, privacyMode } = data.settings;
  const [parts, setParts] = useState<RaybPart[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      document.visibilityState === 'visible' &&
      readRaybParts().then(
        (list) => alive && (setParts(list), setFailed(false)),
        () => alive && setFailed(true)
      );
    void load();
    const timer = window.setInterval(load, 300000);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [today]);

  if (!parts) {
    return failed ? (
      <p className="text-sm" style={{ color: 'var(--ink2)' }}>
        No se pudo consultar tu parte de Ray-B. Se reintenta solo.
      </p>
    ) : null;
  }

  const account = accounts.find((a) => a.currency === primaryCurrency && a.type !== 'credit_card') || accounts[0];
  // Con el tipo de cambio que tiene ese pago en Ray-B
  const inAccount = (p: RaybPart) =>
    p.cur === account?.currency ? p.a : convertCurrency(p.cur === 'USD' ? p.a * p.tc : p.a, 'PEN', account?.currency || 'PEN', data.settings);
  const skipped = new Set(data.settings.raybSkip || []);
  const done = new Set(data.transactions.map((t) => t.id));
  const txId = (p: RaybPart) => `rayb_${p.id}`;
  const toMove = parts.filter((p) => p.st === 'retirado' && p.date >= SINCE && !done.has(txId(p)) && !skipped.has(p.id));
  const totals = (st: RaybPart['st']) =>
    (['USD', 'PEN'] as const)
      .map((cur) => [cur, parts.filter((p) => p.st === st && p.cur === cur).reduce((s, p) => s + p.a, 0)] as const)
      .filter(([, n]) => n > 0)
      .map(([cur, n]) => formatMoney(n, cur, privacyMode))
      .join(' + ');
  const ready = totals('listo');
  const waiting = totals('porcobrar');
  if (!toMove.length && !ready && !waiting) return null;

  const move = (p: RaybPart) => {
    if (!account) return;
    addTransaction({
      id: txId(p),
      type: 'income',
      amount: inAccount(p),
      currency: account.currency,
      categoryId: 'cat_business',
      accountId: account.id,
      description: `Ray-B: ${p.t}`,
      date: p.date > today ? today : p.date,
      notes: `${p.k}${p.cur === 'USD' && account.currency !== 'USD' ? `, ${formatMoney(p.a, 'USD')} a ${p.tc}` : ''}`,
    });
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
            Ya lo retiraste, falta sumarlo aquí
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
                  + {formatMoney(inAccount(p), account?.currency, privacyMode)}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => move(p)} className="rb-btn h-10 px-4 text-sm">
                    Sumar
                  </button>
                  <button
                    onClick={() => updateSettings({ raybSkip: [...(data.settings.raybSkip || []), p.id] })}
                    className="rb-btn-ghost h-10 px-4 text-sm"
                  >
                    Ya lo tenía
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        ready && (
          <p className="text-sm mt-3" style={{ color: 'var(--ink2)' }}>
            Cuando marques «Ya retiró» en Ray-B, aparecerá aquí para sumarlo.
          </p>
        )
      )}
    </section>
  );
};
