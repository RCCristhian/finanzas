/**
 * El portero (Google cada 90 días, y PIN o Face ID al abrir) es el mismo de acyz.space:
 * vive en el repositorio del portal, en /acceso.js.
 */
export interface Acceso {
  supabaseClient(): Promise<{ auth: { getSession(): Promise<{ data: { session: { access_token: string } | null } }> } }>;
  guard(path: string): Promise<void>;
  offerFace(): Promise<void>;
  faceSupported(): Promise<boolean>;
  hasFace(): boolean;
  enableFace(): Promise<boolean>;
  disableFace(): void;
  faceName: string;
}

export let acceso: Acceso | null = null;

export async function openGate(): Promise<void> {
  if (import.meta.env.DEV) return; // en desarrollo no existe /acceso.js
  const url = '/acceso.js?v=1';
  acceso = (await import(/* @vite-ignore */ url)) as Acceso;
  await acceso.guard('/finanzas/');
}
