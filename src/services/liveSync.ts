import { FinanceData } from '../types';

/**
 * Zero-setup live cloud sync service.
 * Uses a dedicated cloud vault so PC, tablet, and smartphone stay automatically
 * synchronized without requiring tokens, logins, or QR codes.
 */
export const DEFAULT_ROOM_ID = 'cfrccristhian2026blankv4p7k3';
const CUSTOM_ROOM_STORAGE_KEY = 'cf_live_room_id_v1';

export function getActiveRoomId(): string {
  try {
    const custom = localStorage.getItem(CUSTOM_ROOM_STORAGE_KEY)?.trim();
    if (custom && /^[a-zA-Z0-9_-]{6,64}$/.test(custom)) return custom;
  } catch {
    // ignore
  }
  return DEFAULT_ROOM_ID;
}

export function setActiveRoomId(roomId: string | null): string {
  const clean = (roomId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean || clean.length < 6) {
    localStorage.removeItem(CUSTOM_ROOM_STORAGE_KEY);
    return DEFAULT_ROOM_ID;
  }
  localStorage.setItem(CUSTOM_ROOM_STORAGE_KEY, clean);
  return clean;
}

function endpointFor(roomId: string): string {
  return `https://textdb.dev/api/data/${encodeURIComponent(roomId)}`;
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function pullLiveCloud(roomId = getActiveRoomId()): Promise<FinanceData | null> {
  const res = await fetch(`${endpointFor(roomId)}?t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Error al leer nube (${res.status})`);
  }
  const raw = (await res.text()).trim();
  if (!raw) return null;

  // Support both base64-encoded UTF-8 JSON and plain JSON
  let jsonText = raw;
  if (!raw.startsWith('{')) {
    jsonText = decodeBase64Utf8(raw);
  }
  const parsed = JSON.parse(jsonText) as FinanceData;
  if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    return null;
  }
  return parsed;
}

export async function pushLiveCloud(
  data: FinanceData,
  roomId = getActiveRoomId()
): Promise<string> {
  const encoded = encodeBase64Utf8(JSON.stringify(data));
  const res = await fetch(endpointFor(roomId), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain',
    },
    body: encoded,
  });
  if (!res.ok) {
    throw new Error(`Error al guardar en nube (${res.status})`);
  }
  return new Date().toISOString();
}
