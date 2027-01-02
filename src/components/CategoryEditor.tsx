import React, { useState } from 'react';
import { ArrowUp, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Category } from '../types';
import { atHand, expenseChoices, MAX_AT_HAND, plainName } from '../utils/categories';
import { Modal } from './Modal';

const ICONS = ['⛽', '🍔', '🛒', '☕', '🚕', '🏠', '💡', '💊', '👕', '🎁', '🎬', '✈️', '🐾', '🔧', '📚', '📦'];

/** Categorías de gasto: cuáles salen a la mano, en qué orden, y agregar, cambiar o borrar. */
export const CategoryEditor: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { data, saveCategory, deleteCategory, updateSettings } = useFinance();
  const [form, setForm] = useState<{ id?: string; name: string; icon: string } | null>(null);
  const first = atHand(data);
  // El orden se mantiene mientras se edita; solo cambia lo que se toca
  const list = expenseChoices(data);
  const removed = data.categories.filter((c) => c.type === 'expense' && c.hidden);
  const full = first.length >= MAX_AT_HAND;

  const setFirst = (ids: string[]) => updateSettings({ quickCats: ids });
  const toggle = (id: string) => setFirst(first.includes(id) ? first.filter((x) => x !== id) : [...first, id]);
  const up = (id: string) => {
    const i = first.indexOf(id);
    const next = [...first];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    setFirst(next);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form?.name.trim();
    if (!form || !name) return;
    const old = data.categories.find((c) => c.id === form.id);
    saveCategory(old ? { ...old, name, icon: form.icon } : { name, icon: form.icon, type: 'expense', color: '#E0354F', bucket: 'wants' });
    setForm(null);
  };
  const icon = 'w-10 h-10 rounded-full grid place-items-center shrink-0 disabled:opacity-30';

  const row = (c: Category) => {
    const i = first.indexOf(c.id);
    return (
      <li key={c.id} className="flex items-center gap-1 py-1" style={{ borderTop: '1px solid var(--line)' }}>
        <button
          type="button"
          onClick={() => toggle(c.id)}
          disabled={i < 0 && full}
          aria-pressed={i >= 0}
          aria-label={`${i >= 0 ? 'Quitar de' : 'Poner'} a la mano: ${c.name}`}
          className={icon}
          style={{ color: i >= 0 ? 'var(--warn)' : 'var(--ink3)' }}
        >
          <Star className="w-[18px] h-[18px]" fill={i >= 0 ? 'currentColor' : 'none'} />
        </button>
        <span className="text-xl w-8 text-center shrink-0" aria-hidden="true">{c.icon}</span>
        <span className="flex-1 min-w-0 text-sm font-semibold break-words" style={{ color: 'var(--ink)' }}>{plainName(c.name)}</span>
        {i > 0 && (
          <button type="button" onClick={() => up(c.id)} aria-label={`Subir ${c.name}`} className={icon} style={{ color: 'var(--ink2)' }}>
            <ArrowUp className="w-4 h-4" />
          </button>
        )}
        <button type="button" onClick={() => setForm({ id: c.id, name: plainName(c.name), icon: c.icon })} aria-label={`Editar ${c.name}`} className={icon} style={{ color: 'var(--ink2)' }}>
          <Pencil className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => deleteCategory(c.id)} disabled={list.length <= 1} aria-label={`Borrar ${c.name}`} className={icon} style={{ color: 'var(--bad)' }}>
          <Trash2 className="w-4 h-4" />
        </button>
      </li>
    );
  };

  return (
    <Modal open onClose={form ? () => setForm(null) : onClose} title={form ? (form.id ? 'Editar categoría' : 'Nueva categoría') : 'Categorías de gasto'}>
      {form ? (
        <form onSubmit={save} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>Nombre</span>
            <input type="text" required maxLength={24} autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Café" className="rb-input text-base" />
          </label>
          <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Ícono">
            {[...new Set([form.icon, ...ICONS])].slice(0, 16).map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={form.icon === x}
                onClick={() => setForm({ ...form, icon: x })}
                className="h-11 rounded-xl text-xl"
                style={{ background: form.icon === x ? 'var(--hanko)' : 'var(--glass2)', border: '1px solid var(--line)' }}
              >
                {x}
              </button>
            ))}
          </div>
          <button type="submit" className="rb-btn w-full h-12 text-base">Guardar</button>
        </form>
      ) : (
        <>
          <button type="button" onClick={() => setForm({ name: '', icon: '📦' })} className="rb-btn w-full h-12 mb-4 text-base">
            <Plus className="w-4 h-4" /> Nueva categoría
          </button>
          <p className="text-sm mb-3" style={{ color: 'var(--ink2)' }}>
            Las que tienen estrella salen primero{full ? `. Ya están las ${MAX_AT_HAND} que caben` : ''}.
          </p>
          <ul>{list.map(row)}</ul>
          {removed.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold mb-2" style={{ color: 'var(--ink2)' }}>Borradas: toca una para recuperarla</p>
              <div className="flex flex-wrap gap-2">
                {removed.map((c) => (
                  <button key={c.id} type="button" onClick={() => saveCategory({ ...c, hidden: false })} className="rb-btn-ghost h-10 px-3.5 text-xs">
                    {c.icon} {plainName(c.name)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
};
