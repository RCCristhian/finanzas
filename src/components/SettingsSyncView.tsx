import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Cloud,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  Shield,
  Download,
  Upload,
  Trash2,
  Sparkles,
  Plus,
  Lock,
  Unlink,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { buildMagicSyncUrl } from '../services/gistSync';
import { exportFullBackupJSON, exportTransactionsCSV } from '../utils/export';
import { CategoryType, Currency, FinanceData } from '../types';

export const SettingsSyncView: React.FC = () => {
  const {
    data,
    syncConfig,
    syncStatus,
    syncError,
    notify,
    updateSettings,
    connectCloudSync,
    disconnectCloudSync,
    syncNow,
    loadDemoDataset,
    resetAllData,
    importFullData,
    saveCategory,
    deleteCategory,
  } = useFinance();

  // Cloud sync form
  const [tokenInput, setTokenInput] = useState('');
  const [gistIdInput, setGistIdInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  // PIN form
  const [pinInput, setPinInput] = useState('');

  // Exchange rate
  const [usdPenInput, setUsdPenInput] = useState(String(data.settings.ratesPerUsd.PEN || 3.75));

  // New Category form
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('🏷️');
  const [catType, setCatType] = useState<CategoryType>('expense');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUsdPenInput(String(data.settings.ratesPerUsd.PEN || 3.75));
  }, [data.settings.ratesPerUsd.PEN]);

  useEffect(() => {
    if (showQr && syncConfig?.token && syncConfig?.gistId) {
      const url = buildMagicSyncUrl(syncConfig);
      QRCode.toDataURL(url, {
        width: 240,
        margin: 2,
        color: { dark: '#020617', light: '#ffffff' },
      })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    }
  }, [showQr, syncConfig]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setConnecting(true);
    try {
      await connectCloudSync(tokenInput.trim(), gistIdInput.trim() || undefined);
      setTokenInput('');
      setGistIdInput('');
      setShowQr(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error al conectar', 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleCopyMagicLink = async () => {
    if (!syncConfig) return;
    const url = buildMagicSyncUrl(syncConfig);
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    notify('Enlace mágico copiado. Ábrelo en tu celular o tablet para sincronizar.');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FinanceData;
        if (!parsed.accounts || !parsed.transactions) {
          throw new Error('Archivo inválido');
        }
        importFullData(parsed);
      } catch {
        notify('El archivo seleccionado no es un respaldo válido', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    saveCategory({
      name: catName.trim(),
      icon: catIcon.trim() || '🏷️',
      type: catType,
      color: catType === 'income' ? '#10b981' : '#3b82f6',
      bucket: catType === 'expense' ? 'wants' : undefined,
    });
    setCatName('');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Sincronización Multi-Dispositivo y Configuración
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Usa tu misma información financiera en tu PC, tablet y celular en tiempo real
        </p>
      </div>

      {/* 1. CLOUD SYNC SECTION */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Nube Privada (PC + Tablet + Celular)
                {syncConfig && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-500">
                    ACTIVA
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Guarda tus datos en un <strong>GitHub Gist Secreto (privado)</strong> de tu propia cuenta. Gratis para siempre y sin exponer datos al código público.
              </p>
            </div>
          </div>
        </div>

        {!syncConfig ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-slate-900 dark:text-white">
                Cómo activarlo en 30 segundos (solo la primera vez):
              </p>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  Haz clic en el botón de abajo para abrir GitHub con el permiso{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">
                    gist
                  </code>{' '}
                  ya marcado.
                </li>
                <li>
                  Baja hasta el final en GitHub, pulsa <strong>"Generate token"</strong> y copia el código que empieza con{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono">
                    ghp_...
                  </code>
                </li>
                <li>
                  Pégalo aquí y pulsa <strong>Conectar</strong>. Luego escanea el QR con tu celular o tablet y ¡listo!
                </li>
              </ol>
              <div className="pt-1">
                <a
                  href="https://github.com/settings/tokens/new?scopes=gist&description=ControlFinanzas-Sync"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90"
                >
                  Paso 1: Generar Token en GitHub <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <form onSubmit={handleConnect} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Paso 2: Pega tu GitHub Token (solo permiso gist)
                </label>
                <input
                  type="password"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-500">
                  ID de Bóveda / Gist existente (opcional — déjalo vacío y lo detecta o crea automáticamente)
                </label>
                <input
                  type="text"
                  value={gistIdInput}
                  onChange={(e) => setGistIdInput(e.target.value)}
                  placeholder="Automático"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                />
              </div>

              {syncError && (
                <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">
                  {syncError}
                </p>
              )}

              <button
                type="submit"
                disabled={connecting}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-sm font-bold shadow-sm"
              >
                {connecting ? 'Conectando...' : 'Conectar y Activar Sincronización'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  Conectado como @{syncConfig.githubUser || 'GitHub'}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Estado:{' '}
                  <strong>
                    {syncStatus === 'syncing'
                      ? 'Sincronizando...'
                      : syncStatus === 'error'
                        ? 'Error al sincronizar'
                        : syncStatus === 'offline'
                          ? 'Sin conexión (guardado local)'
                          : 'Sincronizado automáticamente'}
                  </strong>
                  {syncConfig.lastSyncedAt &&
                    ` · Última vez: ${new Date(syncConfig.lastSyncedAt).toLocaleTimeString('es-PE')}`}
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Gist privado ID: {syncConfig.gistId}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => syncNow('auto')}
                  disabled={syncStatus === 'syncing'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sincronizar ahora
                </button>
                <button
                  onClick={() => setShowQr((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  {showQr ? 'Ocultar QR' : 'Vincular Celular / Tablet'}
                </button>
                <button
                  onClick={() => {
                    if (window.confirm('¿Desconectar la sincronización en este dispositivo?')) {
                      disconnectCloudSync();
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-rose-500/15 hover:text-rose-500"
                >
                  <Unlink className="w-3.5 h-3.5" /> Desconectar
                </button>
              </div>
            </div>

            {syncError && (
              <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{syncError}</p>
            )}

            {/* QR Device Pairing Panel */}
            {showQr && (
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-5">
                {qrDataUrl && (
                  <div className="p-3 bg-white rounded-2xl shadow-md shrink-0">
                    <img src={qrDataUrl} alt="Código QR de vinculación" className="w-44 h-44" />
                  </div>
                )}
                <div className="space-y-2.5 text-center sm:text-left">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    Escanea con tu celular o tablet
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Apunta la cámara de tu celular o tablet a este QR. Abrirá tu página de finanzas ya vinculada y descargará todos tus datos automáticamente.
                    <br />
                    <span className="text-amber-500 font-medium">
                      Privado: no compartas este QR ni el enlace con otras personas.
                    </span>
                  </p>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                    <button
                      onClick={handleCopyMagicLink}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLink ? '¡Copiado!' : 'Copiar Enlace Mágico'}
                    </button>
                    <button
                      onClick={() => syncNow('pull')}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Forzar descarga de nube
                    </button>
                    <button
                      onClick={() => syncNow('push')}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Forzar subida a nube
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. GENERAL SETTINGS & CURRENCY */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 dark:text-white">
          Moneda, Tipo de Cambio y Perfil
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Tu nombre / título</label>
            <input
              type="text"
              value={data.settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Moneda principal</label>
            <select
              value={data.settings.primaryCurrency}
              onChange={(e) => updateSettings({ primaryCurrency: e.target.value as Currency })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            >
              <option value="PEN">Soles peruanos (S/)</option>
              <option value="USD">Dólares (USD $)</option>
              <option value="COP">Pesos colombianos (COP)</option>
              <option value="MXN">Pesos mexicanos (MXN)</option>
              <option value="EUR">Euros (€)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tipo de cambio (1 USD = S/)</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.01"
                value={usdPenInput}
                onChange={(e) => setUsdPenInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  const n = parseFloat(usdPenInput);
                  if (n > 0) {
                    updateSettings({
                      ratesPerUsd: { ...data.settings.ratesPerUsd, PEN: n },
                    });
                    notify(`Tipo de cambio actualizado: 1 USD = S/ ${n}`);
                  }
                }}
                className="px-3 rounded-xl bg-emerald-500 text-white text-xs font-bold"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. PIN SECURITY */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-emerald-500" />
          <h3 className="font-bold text-slate-900 dark:text-white">Bloqueo con PIN (Opcional)</h3>
        </div>
        <p className="text-xs text-slate-500">
          Protege el acceso rápido en tu celular, tablet o PC con un código de 4 dígitos.
        </p>
        {data.settings.pinCode ? (
          <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Shield className="w-4 h-4" /> Bloqueo por PIN activado
            </span>
            <button
              onClick={() => {
                updateSettings({ pinCode: null });
                notify('PIN desactivado', 'info');
              }}
              className="text-xs font-bold text-rose-500 hover:underline"
            >
              Quitar PIN
            </button>
          </div>
        ) : (
          <div className="flex gap-2 max-w-xs">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4 dígitos (ej. 1234)"
              className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono tracking-widest"
            />
            <button
              onClick={() => {
                if (pinInput.length !== 4) {
                  notify('El PIN debe tener exactamente 4 números', 'error');
                  return;
                }
                updateSettings({ pinCode: pinInput });
                setPinInput('');
                notify('PIN activado');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
            >
              Activar
            </button>
          </div>
        )}
      </div>

      {/* 4. CUSTOM CATEGORIES */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 dark:text-white">Categorías Personalizadas</h3>
        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={catIcon}
            onChange={(e) => setCatIcon(e.target.value)}
            className="w-14 text-center px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-lg"
            title="Emoji"
          />
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Nombre de categoría (ej. Café, Inversiones...)"
            className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
          />
          <select
            value={catType}
            onChange={(e) => setCatType(e.target.value as CategoryType)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
          >
            <option value="expense">Gasto</option>
            <option value="income">Ingreso</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>

        <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pt-1">
          {data.categories.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <span>{c.icon}</span>
              <span>{c.name}</span>
              <span
                className={`text-[10px] px-1.5 rounded-full ${
                  c.type === 'income'
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {c.type === 'income' ? 'Ing' : 'Gas'}
              </span>
              <button
                onClick={() => deleteCategory(c.id)}
                className="text-slate-400 hover:text-rose-500 ml-0.5"
                title="Eliminar categoría"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* 5. BACKUP & DATA MANAGEMENT */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-3">
        <h3 className="font-bold text-slate-900 dark:text-white">Respaldos y Datos</h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => exportFullBackupJSON(data)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Descargar Respaldo (JSON)
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
          >
            <Upload className="w-4 h-4" /> Restaurar Respaldo (JSON)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportJson}
          />
          <button
            onClick={() => exportTransactionsCSV(data)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Exportar Excel (CSV)
          </button>
          <button
            onClick={() => {
              if (window.confirm('¿Reemplazar los datos actuales con datos de ejemplo?')) {
                loadDemoDataset();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 text-xs font-semibold"
          >
            <Sparkles className="w-4 h-4" /> Cargar Datos de Ejemplo
          </button>
          <button
            onClick={() => {
              if (
                window.confirm(
                  '¿Seguro que deseas borrar TODOS tus datos y empezar desde cero? Esta acción sobreescribirá tu respaldo local.'
                )
              ) {
                resetAllData();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold"
          >
            <Trash2 className="w-4 h-4" /> Reiniciar Todo a Cero
          </button>
        </div>
      </div>
    </div>
  );
};
