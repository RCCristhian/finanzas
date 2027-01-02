import { acceso } from './acceso';

/** Una parte tuya de un pago de Ray-B, calculada allá con las mismas cuentas de su Finanzas. Solo se lee. */
export interface RaybPart {
  id: string;
  t: string;
  k: string;
  a: number;
  cur: 'USD' | 'PEN';
  tc: number;
  st: 'retirado' | 'listo' | 'porcobrar';
  date: string;
}

export async function readRaybParts(): Promise<RaybPart[]> {
  const sb = await acceso?.supabaseClient();
  const session = (await sb?.auth.getSession())?.data.session;
  if (!session) throw new Error('sin sesión');
  const r = await fetch('https://ray-b.com/api/novedades.php?resumen=1', {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(14000),
  });
  if (!r.ok) throw new Error(String(r.status));
  const list = (await r.json()).parte;
  if (!Array.isArray(list)) throw new Error('sin datos');
  return list;
}
