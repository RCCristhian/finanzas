import React, { useState, useEffect, useRef } from 'react';
import {
  RefreshCw,
  Shield,
  Download,
  Upload,
  Trash2,
  Sparkles,
  Plus,
  Lock,
  Radio,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { exportFullBackupJSON, exportTransactionsCSV } from '../utils/export';
import { acceso } from '../services/acceso';
import { CategoryType, Currency, FinanceData } from '../types';

/** El PIN y Google son los de acyz.space; aquí solo se activa o se quita Face ID en este equipo. */
const FaceCard: React.FC<{ onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void }> = ({ onNotify }) => {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(() => acceso?.hasFace() ?? false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    acceso?.faceSupported().then(setSupported);
  }, []);
  const name = acceso?.faceName ?? 'Face ID';
  const label = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <div className="rb-box p-5 sm:p-6 space-y-3">
      <div className="flex items-center gap-2">
        <Lock className="w-4 h-4 shrink-0" style={{ color: 'var(--hanko-hi)' }} />
        <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
          Entrar con {name}
        </h3>
      </div>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--ink3)' }}>
        {on || supported
          ? 'Abre Finanzas y acyz.space sin poner el PIN. Se activa por separado en cada equipo.'
          : 'Este equipo o navegador no lo permite. Sigues entrando con tu PIN.'}
      </p>
      {on ? (
        <div className="flex items-center justify-between gap-2 p-3 rounded-2xl" style={{ background: 'var(--ok-bg)' }}>
          <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--ok)' }}>
            <Shield className="w-4 h-4" /> {label}: activado
          </span>
          <button
            type="button"
            onClick={() => {
              acceso?.disableFace();
              setOn(false);
              onNotify('Desactivado en este equipo', 'info');
            }}
            className="text-xs font-bold hover:underline cursor-pointer min-h-[32px]"
            style={{ color: 'var(--bad)' }}
          >
            Quitar
          </button>
        </div>
      ) : (
        supported && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = (await acceso?.enableFace()) ?? false;
              setBusy(false);
              setOn(ok);
              onNotify(ok ? `${label}: activado` : 'No se activó. Inténtalo otra vez.', ok ? 'success' : 'error');
            }}
            className="rb-btn h-[42px] px-5 w-full"
          >
            Activar {name}
          </button>
        )
      )}
    </div>
  );
};

export const SettingsSyncView: React.FC = () => {
  const {
    data,
    roomId,
    syncStatus,
    lastSyncedAt,
    syncError,
    notify,
    updateSettings,
    syncNow,
    changeRoomId,
    loadDemoDataset,
    resetAllData,
    importFullData,
    saveCategory,
    deleteCategory,
  } = useFinance();

  const [usdPenInput, setUsdPenInput] = useState(String(data.settings.ratesPerUsd.PEN || 3.75));
  const [customRoomInput, setCustomRoomInput] = useState(roomId);

  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('🏷️');
  const [catType, setCatType] = useState<CategoryType>('expense');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUsdPenInput(String(data.settings.ratesPerUsd.PEN || 3.75));
  }, [data.settings.ratesPerUsd.PEN]);

  useEffect(() => {
    setCustomRoomInput(roomId);
  }, [roomId]);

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
      color: catType === 'income' ? '#7FD1A8' : '#E0354F',
      bucket: catType === 'expense' ? 'wants' : undefined,
    });
    setCatName('');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--ink)' }}>
            Ajustes y Sincronización
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--ink3)' }}>
            Configura tu moneda, categorías personalizadas, Face ID y respaldos sincronizados en vivo.
          </p>
        </div>
      </div>

      {/* 1. LIVE AUTOMATIC CLOUD SYNC STATUS (Zero setup!) */}
      <div className="rb-card-hi p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-white">
                  Sincronización Automática En Vivo
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#7FD1A8] rb-live-dot" />
                  ACTIVA SIN CONFIGURAR
                </span>
              </div>
              <p className="text-xs text-white/85 mt-1.5 max-w-2xl leading-relaxed">
                Cada gasto, ingreso, pago o ajuste que hagas desde tu <strong>PC, tablet o celular</strong> se guarda automáticamente en la nube y aparece en tus otros dispositivos en segundos. No necesitas iniciar sesión ni configurar tokens.
              </p>
              <p className="text-[11px] text-white/75 mt-2">
                Estado:{' '}
                <strong>
                  {syncStatus === 'syncing'
                    ? 'Sincronizando...'
                    : syncStatus === 'offline'
                      ? 'Sin conexión (guardado localmente)'
                      : syncStatus === 'error'
                        ? `Reintentando (${syncError || 'red'})`
                        : 'Al día'}
                </strong>
                {lastSyncedAt && ` · Última actualización: ${new Date(lastSyncedAt).toLocaleTimeString('es-PE')}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={() => syncNow('pull', false)}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-white text-[#1C1D1A] text-xs font-bold shadow-md hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              Actualizar ahora
            </button>
            <button
              onClick={() => syncNow('push', false)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Forzar guardado
            </button>
          </div>
        </div>
      </div>

      {/* Balanced 12-Column Desktop Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7/12): Currency & Profile + Custom Categories */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* 2. GENERAL SETTINGS & CURRENCY */}
          <div className="rb-box p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Moneda, Tipo de Cambio y Perfil
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>
                  Tu nombre / saludo
                </label>
                <input
                  type="text"
                  value={data.settings.userName}
                  onChange={(e) => updateSettings({ userName: e.target.value })}
                  className="rb-input h-[42px] text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>
                  Moneda principal
                </label>
                <select
                  value={data.settings.primaryCurrency}
                  onChange={(e) => updateSettings({ primaryCurrency: e.target.value as Currency })}
                  className="rb-input h-[42px] text-sm"
                >
                  <option value="PEN">Soles peruanos (S/)</option>
                  <option value="USD">Dólares (USD $)</option>
                  <option value="COP">Pesos colombianos (COP)</option>
                  <option value="MXN">Pesos mexicanos (MXN)</option>
                  <option value="EUR">Euros (€)</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--ink2)' }}>
                  Tipo de cambio (1 USD = S/)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={usdPenInput}
                    onChange={(e) => setUsdPenInput(e.target.value)}
                    className="rb-input h-[42px] font-num text-sm min-w-0 flex-1"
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
                    className="rb-btn h-[42px] px-4 shrink-0"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. CUSTOM CATEGORIES */}
          <div className="rb-box p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Categorías Personalizadas
              </h3>
              <span className="rb-tag text-[11px]">{data.categories.filter((c) => !c.hidden).length} categorías</span>
            </div>

            <form
              onSubmit={handleAddCategory}
              className="grid grid-cols-[56px_minmax(0,1fr)] sm:grid-cols-[56px_minmax(0,1fr)_128px_auto] gap-2.5 items-center"
            >
              <input
                type="text"
                value={catIcon}
                onChange={(e) => setCatIcon(e.target.value)}
                className="rb-input w-full h-[42px] text-center text-lg px-1"
                title="Emoji"
              />
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Nueva categoría (ej. Café, Inversiones...)"
                className="rb-input w-full h-[42px] text-sm min-w-0"
              />
              <select
                value={catType}
                onChange={(e) => setCatType(e.target.value as CategoryType)}
                className="rb-input w-full h-[42px] text-xs font-bold"
              >
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
              </select>
              <button type="submit" className="rb-btn h-[42px] px-4 shrink-0 whitespace-nowrap">
                <Plus className="w-4 h-4" /> Agregar
              </button>
            </form>

            <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto rb-scroll pt-1 pr-1">
              {data.categories.filter((c) => !c.hidden).map((c) => (
                <span key={c.id} className="rb-tag py-1.5 px-3">
                  <span>{c.icon}</span>
                  <span style={{ color: 'var(--ink)' }}>{c.name}</span>
                  <span
                    className="text-[10px] font-bold"
                    style={{ color: c.type === 'income' ? 'var(--ok)' : 'var(--bad)' }}
                  >
                    {c.type === 'income' ? 'Ing' : 'Gas'}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteCategory(c.id)}
                    className="ml-0.5 hover:opacity-100 opacity-60 cursor-pointer"
                    title="Eliminar categoría"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5/12): Security PIN, Sync Room, Backups */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* 4. FACE ID */}
          <FaceCard onNotify={notify} />

          {/* 5. ADVANCED ROOM ID */}
          <div className="rb-box p-5 sm:p-6 space-y-3">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Espacio de Sincronización (Opcional)
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink3)' }}>
              Por defecto todos tus equipos comparten el mismo espacio automáticamente.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={customRoomInput}
                onChange={(e) => setCustomRoomInput(e.target.value)}
                className="rb-input h-[42px] flex-1 min-w-0 text-xs font-num"
              />
              <button
                type="button"
                onClick={() => changeRoomId(customRoomInput)}
                className="rb-btn-ghost h-[42px] px-5 shrink-0"
              >
                Usar
              </button>
            </div>
          </div>

          {/* 6. BACKUP & DATA MANAGEMENT */}
          <div className="rb-box p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Respaldos y Gestión de Datos
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button onClick={() => exportFullBackupJSON(data)} className="rb-btn-ghost h-10 w-full justify-center">
                <Download className="w-4 h-4 shrink-0" /> Respaldo JSON
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="rb-btn-ghost h-10 w-full justify-center">
                <Upload className="w-4 h-4 shrink-0" /> Restaurar JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportJson}
              />
              <button onClick={() => exportTransactionsCSV(data)} className="rb-btn-ghost h-10 w-full justify-center">
                <Download className="w-4 h-4 shrink-0" /> Exportar Excel (CSV)
              </button>
              <button
                onClick={() => {
                  if (window.confirm('¿Cargar datos de ejemplo en todos tus dispositivos?')) {
                    loadDemoDataset();
                  }
                }}
                className="rb-btn-ghost h-10 w-full justify-center"
                style={{ color: 'var(--ok)' }}
              >
                <Sparkles className="w-4 h-4 shrink-0" /> Restaurar Datos Demo
              </button>
            </div>

            <div className="pt-3" style={{ borderTop: '1px solid var(--line)' }}>
              <button
                onClick={() => {
                  if (window.confirm('¿Borrar TODOS los datos y empezar desde cero en todos tus dispositivos?')) {
                    resetAllData();
                  }
                }}
                className="rb-btn-ghost h-10 w-full justify-center"
                style={{ color: 'var(--bad)', borderColor: 'rgba(255, 138, 154, 0.25)' }}
              >
                <Trash2 className="w-4 h-4 shrink-0" /> Reiniciar Todo a Cero
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
