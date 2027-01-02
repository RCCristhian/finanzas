import { Category, FinanceData } from '../types';

/** Gasolina es de las que más se usan: siempre existe, aunque se puede borrar. */
const GAS: Category = { id: 'cat_gas', name: 'Gasolina', type: 'expense', icon: '⛽', color: '#06b6d4', bucket: 'needs' };
export const withGas = (list: Category[]): Category[] =>
  list.some((c) => c.id === GAS.id) ? list : [...list, GAS];

const AT_HAND = [GAS.id, 'cat_dining'];
const EVERYDAY = ['cat_food', 'cat_transport', 'cat_entertainment', 'cat_health', 'cat_shopping'];
export const MAX_AT_HAND = 7;

/** Las que están a la mano, en su orden. */
export function atHand(data: FinanceData): string[] {
  const live = new Set(data.categories.filter((c) => !c.hidden && c.type === 'expense').map((c) => c.id));
  return (data.settings.quickCats || AT_HAND).filter((id) => live.has(id));
}

/** Gastos para elegir: primero las de a la mano, después las que más usa. Sin las borradas. */
export function expenseChoices(data: FinanceData): Category[] {
  const first = atHand(data);
  const uses = new Map<string, number>();
  for (const t of data.transactions) uses.set(t.categoryId, (uses.get(t.categoryId) || 0) + 1);
  const place = (list: string[], id: string) => (list.includes(id) ? list.indexOf(id) : list.length);
  return data.categories
    .filter((c) => c.type === 'expense' && !c.hidden)
    .sort(
      (a, b) =>
        place(first, a.id) - place(first, b.id) ||
        (uses.get(b.id) || 0) - (uses.get(a.id) || 0) ||
        place(EVERYDAY, a.id) - place(EVERYDAY, b.id)
    );
}

/** Nombre corto para que quepa bajo el icono: lo que va antes de «/» o «(». */
const SHORT: Record<string, string> = {
  Alimentación: 'Mercado',
  Restaurantes: 'Comida',
  Entretenimiento: 'Salidas',
  Suscripciones: 'Suscrip.',
  'Pago de Deudas': 'Deudas',
  'Cuidado Personal': 'Personal',
  'Otros Gastos': 'Otros',
  'Otros Ingresos': 'Otros',
};
export function shortName(name: string): string {
  const base = name.split(/\s*[/(]/)[0].trim() || name;
  return SHORT[base] || base;
}
/** El mismo nombre, sin recortar, para las listas con espacio. */
export const plainName = (name: string): string =>
  shortName(name).endsWith('.') ? name.split(/\s*[/(]/)[0].trim() : shortName(name);
