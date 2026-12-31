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
import { CategoryType, Currency, FinanceData } from '../types';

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

  const [pinInput, setPinInput] = useState('');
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
    <div className="space-y-5 max-w-4xl">
      {/* 1. LIVE AUTOMATIC CLOUD SYNC STATUS (Zero setup!) */}
      <div className="rb-card-hi p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-white">
                  Sincronización Automática En Vivo
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#7FD1A8] rb-live-dot" />
                  ACTIVA SIN CONFIGURAR
                </span>
              </div>
              <p className="text-xs text-white/85 mt-1 max-w-xl leading-relaxed">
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

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => syncNow('pull', false)}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white text-[#1C1D1A] text-xs font-bold shadow-md hover:opacity-90"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              Actualizar ahora
            </button>
            <button
              onClick={() => syncNow('push', false)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold"
            >
              Forzar guardado
            </button>
          </div>
        </div>
      </div>

      {/* 2. GENERAL SETTINGS & CURRENCY */}
      <div className="rb-box p-6 space-y-4">
        <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
          Moneda, Tipo de Cambio y Perfil
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Tu nombre / saludo
            </label>
            <input
              type="text"
              value={data.settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
              className="rb-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Moneda principal
            </label>
            <select
              value={data.settings.primaryCurrency}
              onChange={(e) => updateSettings({ primaryCurrency: e.target.value as Currency })}
              className="rb-input text-sm"
            >
              <option value="PEN">Soles peruanos (S/)</option>
              <option value="USD">Dólares (USD $)</option>
              <option value="COP">Pesos colombianos (COP)</option>
              <option value="MXN">Pesos mexicanos (MXN)</option>
              <option value="EUR">Euros (€)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--ink2)' }}>
              Tipo de cambio (1 USD = S/)
            </label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.01"
                value={usdPenInput}
                onChange={(e) => setUsdPenInput(e.target.value)}
                className="rb-input font-num text-sm"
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
                className="rb-btn px-4"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. CUSTOM CATEGORIES */}
      <div className="rb-box p-6 space-y-4">
        <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
          Categorías Personalizadas
        </h3>
        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={catIcon}
            onChange={(e) => setCatIcon(e.target.value)}
            className="rb-input w-14 text-center text-lg px-2"
            title="Emoji"
          />
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Nueva categoría (ej. Café, Inversiones...)"
            className="rb-input flex-1 min-w-[180px] text-sm"
          />
          <select
            value={catType}
            onChange={(e) => setCatType(e.target.value as CategoryType)}
            className="rb-input w-auto text-xs font-bold"
          >
            <option value="expense">Gasto</option>
            <option value="income">Ingreso</option>
          </select>
          <button type="submit" className="rb-btn px-4">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>

        <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto rb-scroll pt-1">
          {data.categories.map((c) => (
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
                onClick={() => deleteCategory(c.id)}
                className="ml-0.5 hover:opacity-100 opacity-60"
                title="Eliminar categoría"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* 4. OPTIONAL PIN & ADVANCED ROOM ID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rb-box p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4" style={{ color: 'var(--hanko-hi)' }} />
            <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Bloqueo con PIN (Opcional)
            </h3>
          </div>
          <p className="text-xs" style={{ color: 'var(--ink3)' }}>
            Código rápido de 4 dígitos al abrir el panel.
          </p>
          {data.settings.pinCode ? (
            <div className="flex items-center justify-between p-3 rounded-2xl" style={{ background: 'var(--ok-bg)' }}>
              <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--ok)' }}>
                <Shield className="w-4 h-4" /> PIN activado
              </span>
              <button
                onClick={() => {
                  updateSettings({ pinCode: null });
                  notify('PIN desactivado', 'info');
                }}
                className="text-xs font-bold hover:underline"
                style={{ color: 'var(--bad)' }}
              >
                Quitar PIN
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4 dígitos"
                className="rb-input flex-1 text-sm tracking-widest font-num"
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
                className="rb-btn px-4"
              >
                Activar
              </button>
            </div>
          )}
        </div>

        <div className="rb-box p-6 space-y-3">
          <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
            Espacio de Sincronización (Opcional)
          </h3>
          <p className="text-xs" style={{ color: 'var(--ink3)' }}>
            Por defecto todos tus equipos comparten el mismo espacio demo automáticamente.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={customRoomInput}
              onChange={(e) => setCustomRoomInput(e.target.value)}
              className="rb-input flex-1 text-xs font-num"
            />
            <button
              onClick={() => changeRoomId(customRoomInput)}
              className="rb-btn-ghost shrink-0"
            >
              Usar
            </button>
          </div>
        </div>
      </div>

      {/* 5. BACKUP & DATA MANAGEMENT */}
      <div className="rb-box p-6 space-y-3">
        <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
          Respaldos, Exportación y Datos Demo
        </h3>
        <div className="flex flex-wrap gap-2.5">
          <button onClick={() => exportFullBackupJSON(data)} className="rb-btn-ghost">
            <Download className="w-4 h-4" /> Respaldo JSON
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="rb-btn-ghost">
            <Upload className="w-4 h-4" /> Restaurar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportJson}
          />
          <button onClick={() => exportTransactionsCSV(data)} className="rb-btn-ghost">
            <Download className="w-4 h-4" /> Exportar Excel (CSV)
          </button>
          <button
            onClick={() => {
              if (window.confirm('¿Cargar datos de ejemplo en todos tus dispositivos?')) {
                loadDemoDataset();
              }
            }}
            className="rb-btn-ghost"
            style={{ color: 'var(--ok)' }}
          >
            <Sparkles className="w-4 h-4" /> Restaurar Datos Demo
          </button>
          <button
            onClick={() => {
              if (window.confirm('¿Borrar TODOS los datos y empezar desde cero en todos tus dispositivos?')) {
                resetAllData();
              }
            }}
            className="rb-btn-ghost"
            style={{ color: 'var(--bad)' }}
          >
            <Trash2 className="w-4 h-4" /> Reiniciar Todo a Cero
          </button>
        </div>
      </div>
    </div>
  );
};
