import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Delete, Eye, EyeOff, LayoutGrid, Minus, Pencil, Plus, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Category, Transaction } from '../types';
import {
  convertCurrency,
  CURRENCY_META,
  formatMoney,
  getTodayISO,
  roundMoney,
} from '../utils/format';
import { useToday } from '../utils/today';
import { expenseChoices, shortName } from '../utils/categories';
import { CategoryEditor } from './CategoryEditor';

type QuickType = 'expense' | 'income';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
const VISIBLE = 8;

function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const QuickView: React.FC<{ onOpenFull: () => void; startType?: QuickType | null }> = ({ onOpenFull, startType = null }) => {
  const { data, accounts, ready, quickPending, syncStatus, quickAdd, quickUndo, updateSettings } = useFinance();
  const today = useToday();
  const [type, setType] = useState<QuickType | null>(startType);
  const [saved, setSaved] = useState<Transaction | null>(null);

  const hidden = data.settings.privacyMode;
  const primary = data.settings.primaryCurrency;

  const month = useMemo(() => {
    const key = today.slice(0, 7);
    let expense = 0;
    let income = 0;
    for (const t of data.transactions) {
      if (!t.date.startsWith(key)) continue;
      const val = convertCurrency(t.amount, t.currency, primary, data.settings);
      if (t.type === 'expense') expense += val;
      if (t.type === 'income') income += val;
    }
    return { expense, income };
  }, [data.transactions, data.settings, primary, today]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), 7000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const noNetwork = syncStatus === 'offline' || syncStatus === 'error';
  const status = !ready
    ? noNetwork
      ? 'Sin conexión: falta cargar tus datos'
      : 'Cargando tus datos…'
    : quickPending > 0
      ? noNetwork
        ? 'Sin conexión: se subirá solo'
        : 'Guardando…'
      : noNetwork
        ? 'Sin conexión'
        : 'Al día';

  if (type) {
    return (
      <QuickEntry
        key={type}
        type={type}
        onCancel={() => setType(null)}
        onSave={(tx) => {
          setSaved(quickAdd(tx));
          setType(null);
        }}
      />
    );
  }

  return (
    <div className="rb-quick">
      <div className="rb-bg" />
      <header className="relative flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="rb-mark">S/</div>
          <div className="leading-tight">
            <h1 className="font-extrabold text-[15px]">Finanzas</h1>
            <p className="text-xs" style={{ color: noNetwork ? 'var(--warn)' : 'var(--ink3)' }}>
              {status}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => updateSettings({ privacyMode: !hidden })}
          className="w-11 h-11 rounded-full grid place-items-center"
          style={{ color: 'var(--ink2)' }}
          aria-label={hidden ? 'Mostrar montos' : 'Ocultar montos'}
        >
          {hidden ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
        </button>
      </header>

      <div className="relative flex-1 min-h-0 flex flex-col gap-3 py-4">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            disabled={!ready}
            onClick={() => {
              setSaved(null);
              setType(t);
            }}
            className="rb-quick-big"
            data-type={t}
          >
            <span className="rb-quick-sign">
              {t === 'expense' ? <Minus className="w-8 h-8" /> : <Plus className="w-8 h-8" />}
            </span>
            <span className="text-[22px] font-extrabold tracking-tight">
              {t === 'expense' ? 'Agregar gasto' : 'Agregar ingreso'}
            </span>
            <span className="text-sm font-num" style={{ color: 'var(--ink2)' }}>
              Este mes: {formatMoney(month[t], primary, hidden)}
            </span>
          </button>
        ))}
      </div>

      <div className="relative h-14 flex items-center justify-center" aria-live="polite">
        {saved ? (
          <div className="rb-quick-saved">
            <Check className="w-5 h-5 shrink-0" style={{ color: 'var(--ok)' }} />
            <span className="flex-1 min-w-0 truncate text-sm font-semibold">
              {formatMoney(saved.amount, saved.currency, hidden)} · {shortName(saved.description)}
            </span>
            <button
              type="button"
              onClick={() => {
                quickUndo(saved.id);
                setSaved(null);
              }}
              className="h-11 px-3 text-sm font-bold"
              style={{ color: 'var(--hanko-hi)' }}
            >
              Deshacer
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenFull}
            className="h-11 px-4 inline-flex items-center gap-2 text-sm font-semibold"
            style={{ color: 'var(--ink2)' }}
          >
            <LayoutGrid className="w-4 h-4" />
            Ver todo
          </button>
        )}
      </div>
    </div>
  );
};

const QuickEntry: React.FC<{
  type: QuickType;
  onCancel: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
}> = ({ type, onCancel, onSave }) => {
  const { data, accounts } = useFinance();
  const [amount, setAmount] = useState('');
  const [yesterday, setYesterday] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [nudge, setNudge] = useState(0);
  const doneRef = useRef(false);

  // La cuenta empieza en la última que se usó para este tipo de movimiento.
  const [accountId] = useState(() => {
    const last = data.transactions
      .filter((t) => t.type === type && accounts.some((a) => a.id === t.accountId))
      .reduce<Transaction | null>((a, t) => (!a || t.createdAt > a.createdAt ? t : a), null);
    return last?.accountId || accounts[0]?.id || '';
  });
  const account = accounts.find((a) => a.id === accountId) || accounts[0];

  // Primero las de a la mano y después las que más usa. Cambia solo al editarlas.
  const [editing, setEditing] = useState(false);
  const categories = useMemo<Category[]>(
    () => (type === 'expense' ? expenseChoices(data) : data.categories.filter((c) => c.type === 'income' && !c.hidden)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type, data.categories, data.settings.quickCats]
  );
  const income = categories.find((c) => c.id === 'cat_other_inc') || categories[0] || data.categories.find((c) => c.type === 'income');
  const hasMore = categories.length > VISIBLE;
  const shown = showAll || !hasMore ? categories : categories.slice(0, VISIBLE - 1);

  const value = roundMoney(parseFloat(amount) || 0);

  const press = (key: string) =>
    setAmount((prev) => {
      if (key === 'del') return prev.slice(0, -1);
      if (key === '.') return prev.includes('.') ? prev : `${prev || '0'}.`;
      const [whole, cents] = prev.split('.');
      if (cents !== undefined) return cents.length >= 2 ? prev : prev + key;
      if (whole.length >= 7) return prev;
      return prev === '0' ? key : prev + key;
    });

  // Con teclado físico también se puede escribir.
  useEffect(() => {
    if (editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, editing]);

  const save = (cat: Category) => {
    if (doneRef.current) return;
    if (value <= 0 || !account) {
      setShowAll(false);
      setNudge((n) => n + 1);
      return;
    }
    doneRef.current = true;
    onSave({
      type,
      amount: value,
      currency: account.currency,
      categoryId: cat.id,
      accountId: account.id,
      description: type === 'income' ? 'Ingreso' : cat.name,
      date: yesterday ? yesterdayISO() : getTodayISO(),
    });
  };

  return (
    <div className="rb-quick" data-type={type}>
      <div className="rb-bg" />
      <header className="relative flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="w-11 h-11 -ml-2 rounded-full grid place-items-center"
          aria-label="Cancelar"
        >
          <X className="w-6 h-6" />
        </button>
        <h1 className="font-extrabold text-base">{type === 'expense' ? 'Gasto' : 'Ingreso'}</h1>
        <button
          type="button"
          onClick={() => setYesterday((v) => !v)}
          className="rb-quick-chip"
          aria-label={`Fecha: ${yesterday ? 'ayer' : 'hoy'}. Tocar para cambiar`}
        >
          {yesterday ? 'Ayer' : 'Hoy'}
        </button>
      </header>

      <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center py-1">
        <p key={nudge} className={`rb-quick-amount font-num ${nudge ? 'rb-nudge' : ''}`} data-empty={!amount}>
          <span>{CURRENCY_META[account?.currency || data.settings.primaryCurrency].symbol}</span> {amount || '0'}
        </p>
        <p className="text-sm" style={{ color: nudge && value <= 0 ? 'var(--warn)' : 'var(--ink2)' }} aria-live="polite">
          {value <= 0 ? 'Escribe el monto' : type === 'expense' ? 'Toca la categoría y se guarda' : 'Se suma a tu saldo'}
        </p>
      </div>

      {type === 'expense' && (
        <div
          className={`relative grid grid-cols-4 gap-2 ${showAll ? 'overflow-y-auto max-h-[62vh] content-start' : 'shrink-0'}`}
          role="group"
          aria-label="Categoría"
        >
          {shown.map((c) => (
            <button key={c.id} type="button" onClick={() => save(c)} className="rb-quick-cat" data-on={value > 0} title={c.name}>
              <span className="text-2xl leading-none">{c.icon}</span>
              <span className="w-full truncate">{shortName(c.name)}</span>
            </button>
          ))}
          {hasMore && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="rb-quick-cat" data-on="true">
              <LayoutGrid className="w-6 h-6" />
              <span>{showAll ? 'Menos' : 'Más'}</span>
            </button>
          )}
          {(showAll || !hasMore) && (
            <button type="button" onClick={() => setEditing(true)} className="rb-quick-cat" data-on="true">
              <Pencil className="w-6 h-6" />
              <span>Editar</span>
            </button>
          )}
        </div>
      )}

      {!showAll && (
        <div className="relative grid grid-cols-3 gap-2 pt-3 shrink-0">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="rb-quick-key font-num"
              aria-label={k === 'del' ? 'Borrar' : k === '.' ? 'Punto decimal' : k}
            >
              {k === 'del' ? <Delete className="w-6 h-6" /> : k}
            </button>
          ))}
        </div>
      )}

      {editing && <CategoryEditor onClose={() => setEditing(false)} />}

      {/* Un ingreso se guarda solo con el monto; qué es y si se repite se elige en la versión completa. */}
      {type === 'income' && income && (
        <button
          type="button"
          onClick={() => save(income)}
          className="rb-quick-save"
          data-on={value > 0}
        >
          Guardar ingreso
        </button>
      )}
    </div>
  );
};
