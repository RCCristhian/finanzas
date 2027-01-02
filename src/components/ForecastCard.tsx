import React, { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatMoney, formatMonthLabel } from '../utils/format';
import { forecast } from '../utils/forecast';
import { Worth } from '../utils/worth';
import { useToday } from '../utils/today';

const monthName = (key: string) => formatMonthLabel(key).split(' ')[0].toLowerCase();

/** Pronóstico: lo que tienes, más lo que cobrarás, menos lo que gastarás. De este mes o del próximo. */
export const ForecastCard: React.FC<{ worth: Worth }> = ({ worth }) => {
  const { data, updateSettings } = useFinance();
  const today = useToday();
  const [pick, setPick] = useState<0 | 1>(0);
  const [draft, setDraft] = useState<string | null>(null);
  // Abre en el mes actual, y al cambiar de mes vuelve a él
  const month = today.slice(0, 7);
  useEffect(() => setPick(0), [month]);
  const { primaryCurrency, privacyMode } = data.settings;
  const f = forecast(data, worth.main, today);
  if (!f.months.some((m) => m.income || m.out)) return null;
  const m = f.months[pick];
  const name = monthName(m.month);
  const money = (n: number) => formatMoney(n, primaryCurrency, privacyMode);
  const signed = (n: number) => `${n < 0 ? '− ' : ''}${money(Math.abs(n))}`;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseFloat((draft || '').replace(',', '.'));
    updateSettings({ dailyEstimate: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined });
    setDraft(null);
  };

  const parts = [
    { label: 'Suscripciones', value: m.fixed.subs, color: 'var(--violet)' },
    { label: 'Gastos fijos', value: m.fixed.fixed, color: 'var(--warn)' },
    { label: 'Cuotas', value: m.fixed.cuotas, color: 'var(--blue)' },
  ].filter((r) => r.value > 0);
  const row = 'flex items-center gap-3 py-2.5';
  const top = { borderTop: '1px solid var(--line)' };
  const main = 'text-sm font-semibold flex-1 min-w-0';
  const num = 'font-num text-base font-extrabold shrink-0';

  return (
    <div className="rb-box p-5 sm:p-7 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:items-center" data-forecast>
      <div className="min-w-0">
        <div className="inline-flex p-1 rounded-full mb-5" style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }} role="group" aria-label="Mes del pronóstico">
          {f.months.map((x, i) => (
            <button
              key={x.month}
              onClick={() => setPick(i as 0 | 1)}
              aria-pressed={pick === i}
              className="h-9 px-4 rounded-full text-[13px] font-semibold capitalize"
              style={pick === i ? { background: 'var(--ink)', color: 'var(--bg-base)' } : { color: 'var(--ink2)' }}
            >
              {monthName(x.month)}
            </button>
          ))}
        </div>
        <h2 className="text-sm font-semibold" style={{ color: 'var(--ink2)' }}>
          A fin de {name} te quedarías con
        </h2>
        <p
          className="font-num text-[40px] sm:text-[56px] leading-none font-extrabold mt-2.5"
          style={{ color: m.end < 0 ? 'var(--bad)' : 'var(--ink)' }}
        >
          {signed(m.end)}
        </p>
        {worth.other.length > 0 && (
          <p className="font-num text-lg font-extrabold mt-2" style={{ color: 'var(--ok)' }}>
            {worth.other.map((o) => `+ ${formatMoney(o.amount, o.currency, privacyMode)}`).join('  ')}
          </p>
        )}
        <p className="text-sm mt-3" style={{ color: 'var(--ink2)' }}>
          Aproximado. Cambia con cada gasto o ingreso que anotes.
        </p>
      </div>
      <dl className="min-w-0">
        <div className={row}>
          <dt className={main} style={{ color: 'var(--ink)' }}>{pick ? `Empezarías ${name} con` : 'Hoy tienes'}</dt>
          <dd className={num} style={{ color: 'var(--ink)' }}>{signed(m.start)}</dd>
        </div>
        <div className={row} style={top}>
          <dt className={main} style={{ color: 'var(--ink)' }}>{pick ? 'Cobrarás' : 'Te falta cobrar'}</dt>
          <dd className={num} style={{ color: 'var(--ok)' }}>+ {money(m.income)}</dd>
        </div>
        <div className={row} style={top}>
          <dt className={main} style={{ color: 'var(--ink)' }}>{pick ? 'Gastarás' : 'Te falta gastar'}</dt>
          <dd className={num} style={{ color: 'var(--bad)' }}>− {money(m.out)}</dd>
        </div>
        <div className="pb-2.5 pl-4 space-y-2">
          {parts.map((r) => (
            <div key={r.label} className="flex items-center gap-2.5 text-[13px]" style={{ color: 'var(--ink2)' }}>
              <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ background: r.color }} />
              <dt className="flex-1 min-w-0">{r.label}</dt>
              <dd className="font-num font-semibold">{money(r.value)}</dd>
            </div>
          ))}
          <div className="flex items-center gap-2.5 text-[13px]" style={{ color: 'var(--ink2)' }}>
            <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ background: 'var(--ink3)' }} />
            <dt className="flex-1 min-w-0">
              Día a día
              <span className="block text-xs">
                {f.own ? `tu estimado: ${money(f.usual)} al mes` : 'según los gastos que anotas'}
              </span>
            </dt>
            <dd className="shrink-0">
              {draft !== null ? (
                <form onSubmit={save} className="flex items-center gap-2">
                  <input
                    autoFocus
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="Al mes"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    aria-label="Gasto del día a día al mes. Vacío: se calcula solo"
                    className="rb-input w-24 h-10"
                  />
                  <button type="submit" className="rb-btn h-10 px-3.5">Listo</button>
                </form>
              ) : (
                <button
                  onClick={() => setDraft(f.own ? String(f.usual) : '')}
                  aria-label="Cambiar el estimado del día a día"
                  className="font-num font-semibold flex items-center gap-2 min-h-10 pl-3"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {money(m.daily)}
                </button>
              )}
            </dd>
          </div>
        </div>
        <div className={row} style={{ borderTop: '1px solid var(--ink3)' }}>
          <dt className={main} style={{ color: 'var(--ink)' }}>Te quedarías con</dt>
          <dd className="font-num text-lg font-extrabold shrink-0" style={{ color: m.end < 0 ? 'var(--bad)' : 'var(--ok)' }}>{signed(m.end)}</dd>
        </div>
        {!pick && f.spent > 0 && (
          <p className="text-xs" style={{ color: 'var(--ink2)' }}>
            Los {money(f.spent)} que ya gastaste este mes ya están restados de lo que tienes.
          </p>
        )}
      </dl>
    </div>
  );
};
