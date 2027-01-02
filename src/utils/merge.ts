import { FinanceData, Transaction } from '../types';
import { roundMoney } from './format';

/**
 * Junta lo de este equipo con lo de la nube sin que uno borre lo del otro.
 * «base» es lo último que este equipo y la nube tuvieron igual: comparando con ella se sabe
 * qué agregó, cambió o eliminó cada lado.
 */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasIds = (v: unknown): v is Array<Obj & { id: string }> =>
  Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === 'string');

/** Iguales aunque la nube devuelva los campos en otro orden. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
  return false;
}

export const sameData = (a: FinanceData, b: FinanceData): boolean => same({ ...a, updatedAt: '' }, { ...b, updatedAt: '' });

/** Montos que se acumulan: si cambian en los dos lados, se suman los dos cambios. */
const ADDS = new Set(['balance', 'paidAmount', 'currentAmount']);

function mergeValue(key: string, base: unknown, local: unknown, remote: unknown): unknown {
  if (same(local, base)) return remote;
  if (ADDS.has(key) && typeof base === 'number' && typeof local === 'number' && typeof remote === 'number')
    return roundMoney(remote + local - base);
  if (same(remote, base)) return local;
  if (hasIds(local) || hasIds(remote))
    return mergeList((base as Obj[]) || [], (local as Obj[]) || [], (remote as Obj[]) || []);
  if (isObj(local) && isObj(remote)) return mergeObj(isObj(base) ? base : {}, local, remote);
  return local;
}

function mergeObj(base: Obj, local: Obj, remote: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    const v = mergeValue(k, base[k], local[k], remote[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function mergeList(base: Obj[], local: Obj[], remote: Obj[]): Obj[] {
  const b = new Map(base.map((x) => [x.id, x]));
  const l = new Map(local.map((x) => [x.id, x]));
  const inRemote = new Set(remote.map((x) => x.id));
  // Lo que solo está en un lado: si es nuevo o se cambió, se queda; si el otro lado lo eliminó, se va.
  const stays = (x: Obj) => !b.has(x.id) || !same(x, b.get(x.id));
  const added = local.filter((x) => !inRemote.has(x.id) && stays(x));
  const rest = remote.flatMap((r) => {
    const mine = l.get(r.id);
    if (!mine) return stays(r) ? [r] : [];
    return [mergeObj(b.get(r.id) || {}, mine, r)];
  });
  return [...added, ...rest];
}

export function mergeData(
  base: FinanceData,
  local: FinanceData,
  remote: FinanceData,
  apply?: (accounts: FinanceData['accounts'], tx: Transaction, factor: 1 | -1) => FinanceData['accounts']
): FinanceData {
  const out = mergeObj(base as unknown as Obj, local as unknown as Obj, remote as unknown as Obj) as unknown as FinanceData;
  if (!apply) return out;
  // El mismo movimiento agregado en los dos lados (un sueldo automático) cuenta una sola vez en el saldo
  const ids = (d: FinanceData) => new Set(d.transactions.map((t) => t.id));
  const before = ids(base);
  const there = ids(remote);
  const twice = local.transactions.filter((t) => there.has(t.id) && !before.has(t.id));
  return twice.length ? { ...out, accounts: twice.reduce((acc, t) => apply(acc, t, -1), out.accounts) } : out;
}

/** ¿Hay algo que valga la pena guardar? Una página en blanco nunca se sube sobre la nube. */
export const hasContent = (d: FinanceData): boolean =>
  d.transactions.length + d.bills.length + d.incomeSources.length + d.debts.length + d.goals.length + (d.documents?.length || 0) > 0 ||
  d.accounts.some((a) => a.balance !== 0);
