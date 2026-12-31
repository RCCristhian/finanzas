import { CloudSyncConfig, FinanceData } from '../types';

const GIST_FILENAME = 'control-finanzas-db.json';
const GIST_DESCRIPTION = 'Control Finanzas — Bóveda privada sincronizada (NO compartir)';
const SYNC_CONFIG_KEY = 'cf_cloud_sync_config_v1';

export function loadSyncConfig(): CloudSyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudSyncConfig;
    if (!parsed.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSyncConfig(config: CloudSyncConfig | null): void {
  if (!config) {
    localStorage.removeItem(SYNC_CONFIG_KEY);
  } else {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  }
}

/**
 * Generates a Magic Pairing URL using the URL hash fragment (#sync=...).
 * Hash fragments are never transmitted to servers over HTTP.
 */
export function buildMagicSyncUrl(config: CloudSyncConfig): string {
  const payload = JSON.stringify({
    t: config.token,
    g: config.gistId,
  });
  const encoded = btoa(unescape(encodeURIComponent(payload)));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encoded}`;
}

export function parseMagicSyncFromHash(): { token: string; gistId: string } | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#sync=')) return null;
    const encoded = hash.slice('#sync='.length);
    const json = decodeURIComponent(escape(atob(encoded)));
    const parsed = JSON.parse(json) as { t?: string; g?: string };
    if (parsed.t && parsed.g) {
      // Immediately scrub token from browser URL bar & history
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return { token: parsed.t, gistId: parsed.g };
    }
    return null;
  } catch {
    return null;
  }
}

async function githubFetch(url: string, token: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.trim()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub API (${res.status}): ${errText.slice(0, 180) || res.statusText}`);
  }
  return res.json();
}

export async function verifyGithubToken(token: string): Promise<{ login: string }> {
  const user = await githubFetch('https://api.github.com/user', token);
  return { login: user.login || 'usuario' };
}

export async function findOrCreatePrivateGist(
  token: string,
  initialData: FinanceData,
  existingGistId?: string
): Promise<{ gistId: string; remoteData: FinanceData | null; created: boolean; login: string }> {
  const { login } = await verifyGithubToken(token);

  // 1. If a specific Gist ID was provided, fetch it directly
  if (existingGistId?.trim()) {
    const gist = await githubFetch(
      `https://api.github.com/gists/${existingGistId.trim()}`,
      token
    );
    const file = gist.files?.[GIST_FILENAME];
    if (file?.content) {
      try {
        const parsed = JSON.parse(file.content) as FinanceData;
        return { gistId: gist.id, remoteData: parsed, created: false, login };
      } catch {
        // Fallback if empty/corrupted
      }
    }
    return { gistId: gist.id, remoteData: null, created: false, login };
  }

  // 2. Search user's gists for an existing private Control Finanzas vault
  const gists = (await githubFetch(
    'https://api.github.com/gists?per_page=100',
    token
  )) as Array<{ id: string; files?: Record<string, unknown> }>;

  const found = gists.find((g) => g.files && GIST_FILENAME in g.files);
  if (found) {
    const fullGist = await githubFetch(`https://api.github.com/gists/${found.id}`, token);
    const content = fullGist.files?.[GIST_FILENAME]?.content;
    if (content) {
      try {
        const remoteData = JSON.parse(content) as FinanceData;
        return { gistId: found.id, remoteData, created: false, login };
      } catch {
        // Ignore parse error and overwrite
      }
    }
    return { gistId: found.id, remoteData: null, created: false, login };
  }

  // 3. Create a brand new SECRET (private) Gist
  const createdGist = await githubFetch('https://api.github.com/gists', token, {
    method: 'POST',
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(initialData, null, 2),
        },
      },
    }),
  });

  return { gistId: createdGist.id, remoteData: null, created: true, login };
}

export async function pullFromGist(config: CloudSyncConfig): Promise<FinanceData | null> {
  if (!config.token || !config.gistId) return null;
  const gist = await githubFetch(
    `https://api.github.com/gists/${config.gistId}`,
    config.token
  );
  const file = gist.files?.[GIST_FILENAME];
  if (!file) return null;

  let content: string | undefined = file.content;
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    content = await rawRes.text();
  }
  if (!content) return null;
  return JSON.parse(content) as FinanceData;
}

export async function pushToGist(
  config: CloudSyncConfig,
  data: FinanceData
): Promise<string> {
  if (!config.token || !config.gistId) {
    throw new Error('Configuración de sincronización incompleta');
  }
  await githubFetch(`https://api.github.com/gists/${config.gistId}`, config.token, {
    method: 'PATCH',
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(data, null, 2),
        },
      },
    }),
  });
  return new Date().toISOString();
}
