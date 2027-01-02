import React, { useState } from 'react';
import { FileCheck2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Modal } from './Modal';
import { Doc, DocKind } from '../types';
import { addMonths, DOC_KINDS, docState, kindOf, leftText } from '../utils/docs';
import { formatFullDate } from '../utils/format';
import { useToday } from '../utils/today';

const TONE = { expired: 'var(--bad)', soon: 'var(--warn)', ok: 'var(--ok)' };
const DURATIONS = [
  [6, '6 meses'],
  [12, '1 año'],
  [24, '2 años'],
  [36, '3 años'],
  [60, '5 años'],
  [0, 'Otra: pongo la fecha'],
] as const;
const REMIND = [
  [7, '1 semana antes'],
  [15, '15 días antes'],
  [30, '1 mes antes'],
  [60, '2 meses antes'],
  [90, '3 meses antes'],
] as const;

/** Garantías, documentos, seguros, dominios y licencias: cuándo vencen y con cuánta anticipación avisar. */
export const DocsView: React.FC = () => {
  const { data, saveDoc, deleteDoc } = useFinance();
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | undefined>();
  const [kind, setKind] = useState<DocKind>('warranty');
  const [name, setName] = useState('');
  const [bought, setBought] = useState('');
  const [months, setMonths] = useState(12);
  const [expires, setExpires] = useState('');
  const [remind, setRemind] = useState(30);
  const [notes, setNotes] = useState('');

  const docs = [...(data.documents || [])].sort((a, b) => a.expires.localeCompare(b.expires));
  const byDuration = kind === 'warranty' && months > 0;
  const finalDate = byDuration ? (bought ? addMonths(bought, months) : '') : expires;

  const openNew = () => {
    setId(undefined);
    setKind('warranty');
    setName('');
    setBought(today);
    setMonths(12);
    setExpires('');
    setRemind(30);
    setNotes('');
    setOpen(true);
  };
  const openEdit = (d: Doc) => {
    setId(d.id);
    setKind(d.kind);
    setName(d.name);
    setBought(d.bought || '');
    setMonths(d.months || 0);
    setExpires(d.expires);
    setRemind(d.remindDays);
    setNotes(d.notes || '');
    setOpen(true);
  };
  const pickKind = (k: DocKind) => {
    setKind(k);
    if (!id) setRemind(kindOf({ kind: k }).remind);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalDate || !name.trim()) return;
    saveDoc({
      id,
      kind,
      name: name.trim(),
      expires: finalDate,
      remindDays: remind,
      bought: kind === 'warranty' ? bought : '',
      months: byDuration ? months : 0,
      notes: notes.trim(),
    });
    setOpen(false);
  };
  const label = (text: string) => (
    <span className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
      {text}
    </span>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" style={{ color: 'var(--ink2)' }}>
          Anota cuándo vence cada cosa y te avisamos antes.
        </p>
        <button onClick={openNew} className="rb-btn">
          <Plus className="w-4 h-4" /> Agregar
        </button>
      </div>

      {docs.length === 0 ? (
        <div className="rb-box p-10 text-center">
          <FileCheck2 className="w-9 h-9 mx-auto mb-3" style={{ color: 'var(--ink3)' }} />
          <p className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            Aún no hay nada anotado
          </p>
          <p className="text-sm mt-1" style={{ color: 'var(--ink2)' }}>
            Empieza por tu DNI, el SOAT o la garantía de tu última compra.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {docs.map((d) => {
            const state = docState(d, today);
            const k = kindOf(d);
            return (
              <li key={d.id} className="rb-box p-5 flex flex-col">
                <div className="flex items-start gap-3">
                  <span className="text-2xl w-9 text-center shrink-0" aria-hidden="true">
                    {k.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold break-words" style={{ color: 'var(--ink)' }}>
                      {d.name}
                    </h4>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                      {k.label}
                    </p>
                  </div>
                  <button onClick={() => openEdit(d)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-white/10" style={{ color: 'var(--ink2)' }} aria-label={`Editar ${d.name}`}>
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => window.confirm(`¿Eliminar «${d.name}»?`) && deleteDoc(d.id)}
                    className="w-9 h-9 rounded-full grid place-items-center hover:bg-white/10"
                    style={{ color: 'var(--bad)' }}
                    aria-label={`Eliminar ${d.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-end justify-between gap-3 mt-4 pt-3.5" style={{ borderTop: '1px solid var(--line)' }}>
                  <div>
                    <p className="text-base font-extrabold" style={{ color: TONE[state] }}>
                      {leftText(d, today)}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--ink2)' }}>
                      {formatFullDate(d.expires)}
                    </p>
                  </div>
                  {state !== 'ok' && d.kind !== 'warranty' && (
                    <button onClick={() => openEdit(d)} className="rb-btn-ghost h-9 px-3.5 text-xs">
                      Ya lo renové
                    </button>
                  )}
                </div>
                {d.notes && (
                  <p className="text-sm mt-3 break-words" style={{ color: 'var(--ink2)' }}>
                    {d.notes}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={id ? 'Editar' : 'Agregar garantía o documento'}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="group" aria-label="Qué es">
            {DOC_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => pickKind(k.id)}
                className="h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
                style={
                  kind === k.id
                    ? { background: 'rgba(181,18,44,0.22)', border: '1px solid var(--hanko-hi)', color: 'var(--ink)' }
                    : { background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }
                }
              >
                <span aria-hidden="true">{k.icon}</span> {k.label}
              </button>
            ))}
          </div>
          <label className="block">
            {label('Nombre')}
            <input type="text" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={kindOf({ kind }).hint} className="rb-input text-base" />
          </label>
          {kind === 'warranty' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                {label('Fecha de compra')}
                <input type="date" required={byDuration} value={bought} onChange={(e) => setBought(e.target.value)} className="rb-input text-base" />
              </label>
              <label className="block">
                {label('Cuánto dura')}
                <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="rb-input text-base">
                  {DURATIONS.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {byDuration ? (
              <div>
                {label('Vence')}
                <p className="h-11 flex items-center text-base font-bold" style={{ color: 'var(--ink)' }}>
                  {finalDate ? formatFullDate(finalDate) : 'Falta la fecha de compra'}
                </p>
              </div>
            ) : (
              <label className="block">
                {label('Vence')}
                <input type="date" required value={expires} onChange={(e) => setExpires(e.target.value)} className="rb-input text-base" />
              </label>
            )}
            <label className="block">
              {label('Avisarme')}
              <select value={remind} onChange={(e) => setRemind(Number(e.target.value))} className="rb-input text-base">
                {REMIND.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            {label('Nota (opcional)')}
            <input type="text" maxLength={160} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. la boleta está en el cajón" className="rb-input text-base" />
          </label>
          <p className="text-xs" style={{ color: 'var(--ink2)' }}>
            No escribas aquí números de documento ni contraseñas.
          </p>
          <button type="submit" className="rb-btn w-full h-11 text-sm">
            Guardar
          </button>
        </form>
      </Modal>
    </div>
  );
};
