import React, { useState } from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  CalendarClock,
  Briefcase,
  Wallet,
  Target,
  HandCoins,
  Trophy,
  BarChart3,
  Settings,
  Plus,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Sun,
  Menu,
  X,
} from 'lucide-react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { NavTab, Transaction, TransactionType } from './types';
import { formatMonthLabel, getCurrentMonthKey, shiftMonth } from './utils/format';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { BillsView } from './components/BillsView';
import { IncomesView } from './components/IncomesView';
import { AccountsView } from './components/AccountsView';
import { BudgetsView } from './components/BudgetsView';
import { DebtsView } from './components/DebtsView';
import { GoalsView } from './components/GoalsView';
import { ReportsView } from './components/ReportsView';
import { SettingsSyncView } from './components/SettingsSyncView';
import { TransactionModal } from './components/TransactionModal';
import { PinLockScreen } from './components/PinLockScreen';

interface NavEntry {
  id: NavTab;
  label: string;
  shortLabel: string;
  group: 'GENERAL' | 'OPERACIÓN' | 'PLANIFICACIÓN' | 'SISTEMA';
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', label: 'Resumen', shortLabel: 'Inicio', group: 'GENERAL', icon: LayoutDashboard },
  { id: 'transactions', label: 'Movimientos', shortLabel: 'Movs', group: 'GENERAL', icon: ArrowLeftRight },
  { id: 'reports', label: 'Reportes', shortLabel: 'Reportes', group: 'GENERAL', icon: BarChart3 },

  { id: 'bills', label: 'Por Pagar', shortLabel: 'Pagos', group: 'OPERACIÓN', icon: CalendarClock },
  { id: 'incomes', label: 'Sueldos e Ingresos', shortLabel: 'Sueldos', group: 'OPERACIÓN', icon: Briefcase },
  { id: 'accounts', label: 'Cuentas y Tarjetas', shortLabel: 'Cuentas', group: 'OPERACIÓN', icon: Wallet },

  { id: 'budgets', label: 'Presupuestos', shortLabel: 'Topes', group: 'PLANIFICACIÓN', icon: Target },
  { id: 'debts', label: 'Deudas y Cobros', shortLabel: 'Deudas', group: 'PLANIFICACIÓN', icon: HandCoins },
  { id: 'goals', label: 'Metas de Ahorro', shortLabel: 'Metas', group: 'PLANIFICACIÓN', icon: Trophy },

  { id: 'settings', label: 'Ajustes y Datos', shortLabel: 'Ajustes', group: 'SISTEMA', icon: Settings },
];

const GROUPS: Array<NavEntry['group']> = ['GENERAL', 'OPERACIÓN', 'PLANIFICACIÓN', 'SISTEMA'];

const AppShell: React.FC = () => {
  const { data, syncStatus, lastSyncedAt, toast, updateSettings, syncNow } = useFinance();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [collapsed, setCollapsed] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const pendingBillsCount = data.bills.filter((b) => b.status === 'pending').length;
  const isLight = data.settings.theme === 'light';
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  const openNewTx = (type: TransactionType = 'expense') => {
    setEditingTx(null);
    setTxDefaultType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  if (data.settings.pinCode && !pinUnlocked) {
    return (
      <PinLockScreen
        expectedPin={data.settings.pinCode}
        userName={data.settings.userName}
        onUnlock={() => setPinUnlocked(true)}
      />
    );
  }

  const railWidth = collapsed ? 70 : 262;
  const initials = (data.settings.userName || 'CF')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Ray-B Ambient Architectural Backdrop */}
      <div className="rb-bg" />

      {/* DESKTOP / TABLET FLOATING GLASS SIDEBAR RAIL */}
      <aside
        className="hidden lg:flex lg:flex-col rb-glass rb-rail-bleed fixed left-[14px] top-[14px] bottom-[14px] rounded-[30px] p-3 z-30 transition-[width] duration-300 ease-out"
        style={{ width: `${railWidth}px` }}
      >
        {/* Signature Ray-B Floating Collapse Arrow on Right Edge */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Expandir menú' : 'Plegar menú'}
          className="absolute z-20 top-1/2 -translate-y-1/2 -right-[17px] w-[34px] h-[34px] rounded-full flex items-center justify-center transition-transform hover:scale-110"
          style={{
            background: isLight ? '#1C1D1A' : 'rgba(18,19,17,0.9)',
            color: '#F4F2EE',
            border: '2px solid rgba(255,255,255,0.88)',
            boxShadow: '0 6px 20px rgba(0,0,0,0.42), 0 0 0 4px rgba(181,18,44,0.2)',
          }}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        {/* Brand Header with Japanese Hanko Crimson Seal */}
        <div className={`relative z-10 flex items-center gap-3 px-1 pb-3 ${collapsed ? 'justify-center' : ''}`}>
          <div className="rb-seal">
            財<br />務
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-extrabold text-[16px] tracking-wide flex items-center gap-0.5 leading-tight">
                FINANZAS<span style={{ color: 'var(--hanko-hi)' }}>.</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11.5px] mt-0.5" style={{ color: 'var(--ink3)' }}>
                <span
                  className={`w-2 h-2 rounded-full ${syncStatus === 'synced' ? 'rb-live-dot' : ''}`}
                  style={{
                    background:
                      syncStatus === 'error'
                        ? 'var(--bad)'
                        : syncStatus === 'offline'
                          ? 'var(--warn)'
                          : 'var(--ok)',
                  }}
                />
                <span className="truncate">
                  {syncStatus === 'syncing'
                    ? 'Sincronizando...'
                    : syncStatus === 'offline'
                      ? 'Modo sin conexión'
                      : syncStatus === 'error'
                        ? 'Reintentando...'
                        : 'En vivo · Multi-equipo'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Primary Crimson Pill CTA */}
        <div className="relative z-10 mb-2">
          <button
            onClick={() => openNewTx('expense')}
            title="Nuevo movimiento"
            className={`rb-btn w-full ${collapsed ? 'px-0' : ''}`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Nuevo movimiento</span>}
          </button>
        </div>

        {/* Grouped Pill Navigation */}
        <nav className="relative z-10 flex-1 min-h-0 overflow-y-auto rb-scroll-hide py-1 space-y-0.5">
          {GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group);
            return (
              <div key={group}>
                {!collapsed ? (
                  <div
                    className="px-3 pt-3 pb-1 text-[10px] font-bold tracking-[0.14em] uppercase"
                    style={{ color: 'var(--ink3)' }}
                  >
                    {group}
                  </div>
                ) : (
                  <div className="my-2 mx-2 h-px" style={{ background: 'var(--line)' }} />
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={item.label}
                      data-active={active ? 'true' : 'false'}
                      className={`rb-nav-item ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {!collapsed && item.id === 'bills' && pendingBillsCount > 0 && (
                        <span
                          className="min-w-[21px] h-[20px] px-1.5 rounded-full text-[11px] font-bold grid place-items-center text-white"
                          style={{ background: 'var(--hanko)' }}
                        >
                          {pendingBillsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Footer: Ray-B Light/Dark Switch + User Pill */}
        <div className="relative z-10 pt-2.5 space-y-2" style={{ borderTop: '1px solid var(--line)' }}>
          <button
            onClick={() => updateSettings({ theme: isLight ? 'dark' : 'light' })}
            className={`rb-nav-item ${collapsed ? 'justify-center px-0' : ''}`}
            title="Cambiar modo claro / oscuro"
          >
            <Sun className="w-[18px] h-[18px] shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1">Modo claro</span>
                <span className="rb-switch-track" data-on={isLight ? 'true' : 'false'} />
              </>
            )}
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-full transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
            style={{ background: 'var(--glass2)' }}
          >
            <div
              className="w-9 h-9 rounded-full relative flex items-center justify-center text-xs font-extrabold text-white shrink-0"
              style={{
                background: 'var(--hanko)',
                boxShadow: '0 0 0 2px rgba(255,255,255,0.22)',
              }}
            >
              {initials}
              <span
                className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 rounded-full border-2"
                style={{ background: '#3DD68C', borderColor: isLight ? '#fff' : '#161715' }}
              />
            </div>
            {!collapsed && (
              <div className="min-w-0 text-left leading-tight">
                <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                  {data.settings.userName}
                </p>
                <p className="text-[11px] truncate" style={{ color: 'var(--ink3)' }}>
                  {data.settings.primaryCurrency} · En vivo
                </p>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* FLOATING GLASS MAIN PANEL */}
      <div
        className="rb-glass rb-main-panel fixed top-[8px] left-[8px] right-[8px] bottom-[82px] lg:top-[14px] lg:right-[14px] lg:bottom-[14px] rounded-[24px] lg:rounded-[30px] flex flex-col overflow-hidden z-20 transition-[left] duration-300 ease-out"
        style={{ ['--rail-left' as string]: `${railWidth + 28}px` }}
      >
        <style>{`@media (min-width: 1024px) { .rb-main-panel { left: var(--rail-left) !important; } }`}</style>

        {/* Glass Panel Top Header */}
        <header
          className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 shrink-0"
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          {/* Left: Title + Editorial Subline */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden rb-seal" style={{ width: 28, height: 34, fontSize: 11 }}>
              財<br />務
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-[22px] font-extrabold tracking-tight leading-tight truncate">
                {activeTab === 'dashboard'
                  ? `Hola, ${data.settings.userName}`
                  : activeNav?.label || 'Finanzas'}
              </h1>
              <p className="hidden sm:block text-xs mt-0.5 truncate" style={{ color: 'var(--ink3)' }}>
                {activeTab === 'dashboard'
                  ? 'Resumen patrimonial en vivo · sincronizado automáticamente en todos tus dispositivos'
                  : 'Cambios guardados al instante en la nube'}
              </p>
            </div>
          </div>

          {/* Right: Month Switcher + Live Chip + Privacy + Quick CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {/* Month Pill Navigator */}
            <div
              className="flex items-center gap-0.5 p-1 rounded-full"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
            >
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSelectedMonth(getCurrentMonthKey())}
                className="px-2 sm:px-2.5 text-xs font-bold whitespace-nowrap"
                title="Volver al mes actual"
              >
                {formatMonthLabel(selectedMonth)}
              </button>
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Live Sync Status Pill */}
            <button
              onClick={() => syncNow('pull', false)}
              className={`rb-tag cursor-pointer h-9 px-3 ${
                syncStatus === 'error'
                  ? 'rb-tag-bad'
                  : syncStatus === 'offline'
                    ? 'rb-tag-warn'
                    : 'rb-tag-ok'
              }`}
              title={
                lastSyncedAt
                  ? `Última sincronización: ${new Date(lastSyncedAt).toLocaleTimeString('es-PE')} — clic para actualizar`
                  : 'Clic para sincronizar ahora'
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {syncStatus === 'syncing'
                  ? 'Guardando'
                  : syncStatus === 'offline'
                    ? 'Offline'
                    : syncStatus === 'error'
                      ? 'Reintentar'
                      : 'En vivo'}
              </span>
            </button>

            {/* Privacy Mode Toggle */}
            <button
              onClick={() => updateSettings({ privacyMode: !data.settings.privacyMode })}
              className="w-9 h-9 rounded-full flex items-center justify-center transition-colors"
              style={{
                background: data.settings.privacyMode ? 'var(--warn-bg)' : 'var(--glass2)',
                border: '1px solid var(--line)',
                color: data.settings.privacyMode ? 'var(--warn)' : 'var(--ink2)',
              }}
              title={data.settings.privacyMode ? 'Mostrar montos' : 'Ocultar montos'}
            >
              {data.settings.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            {/* Mobile Theme Toggle */}
            <button
              onClick={() => updateSettings({ theme: isLight ? 'dark' : 'light' })}
              className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
              title="Cambiar modo claro/oscuro"
            >
              <Sun className="w-4 h-4" />
            </button>

            {/* Quick Register */}
            <button onClick={() => openNewTx('expense')} className="rb-btn h-9 px-3.5 text-xs">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Registrar</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto rb-scroll px-4 sm:px-6 py-5">
          {activeTab === 'dashboard' && (
            <DashboardView
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              onNavigate={setActiveTab}
              onOpenNewTx={openNewTx}
            />
          )}
          {activeTab === 'transactions' && (
            <TransactionsView
              selectedMonth={selectedMonth}
              onEditTx={openEditTx}
              onOpenNewTx={openNewTx}
            />
          )}
          {activeTab === 'bills' && <BillsView />}
          {activeTab === 'incomes' && <IncomesView selectedMonth={selectedMonth} />}
          {activeTab === 'accounts' && <AccountsView />}
          {activeTab === 'budgets' && <BudgetsView selectedMonth={selectedMonth} />}
          {activeTab === 'debts' && <DebtsView />}
          {activeTab === 'goals' && <GoalsView />}
          {activeTab === 'reports' && <ReportsView selectedMonth={selectedMonth} />}
          {activeTab === 'settings' && <SettingsSyncView />}
        </main>
      </div>

      {/* MOBILE FLOATING GLASS DOCK (like ray-b.com/admin mobile bar) */}
      <nav className="lg:hidden rb-glass fixed left-[10px] right-[10px] bottom-[10px] h-[64px] rounded-[26px] px-1.5 z-30 flex items-center safe-pb">
        <div className="relative z-10 grid grid-cols-5 w-full items-center gap-0.5">
          {[
            NAV_ITEMS[0], // Inicio
            NAV_ITEMS[1], // Movs
            NAV_ITEMS[3], // Pagos
            NAV_ITEMS[5], // Cuentas
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 h-[50px] rounded-[18px] text-[10px] font-semibold relative transition-all"
                style={
                  active
                    ? {
                        background: 'var(--glass3)',
                        color: 'var(--ink)',
                        boxShadow: 'inset 0 0 0 1px var(--edge)',
                      }
                    : { color: 'var(--ink3)' }
                }
              >
                <Icon className="w-[19px] h-[19px]" />
                <span>{item.shortLabel}</span>
                {item.id === 'bills' && pendingBillsCount > 0 && (
                  <span
                    className="absolute top-2 right-3 w-2 h-2 rounded-full"
                    style={{ background: 'var(--hanko-hi)' }}
                  />
                )}
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 h-[50px] rounded-[18px] text-[10px] font-semibold"
            style={
              ['incomes', 'budgets', 'debts', 'goals', 'reports', 'settings'].includes(activeTab)
                ? {
                    background: 'var(--glass3)',
                    color: 'var(--ink)',
                    boxShadow: 'inset 0 0 0 1px var(--edge)',
                  }
                : { color: 'var(--ink3)' }
            }
          >
            <Menu className="w-[19px] h-[19px]" />
            <span>Más</span>
          </button>
        </div>
      </nav>

      {/* MOBILE GLASS SHEET MENU */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center p-3"
          style={{ background: 'rgba(8,9,7,0.65)', backdropFilter: 'blur(8px)' }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="rb-glass w-full max-w-md max-h-[82vh] rounded-[28px] overflow-hidden flex flex-col"
            style={{ background: 'var(--glass-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-4 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <div className="flex items-center gap-3">
                <div className="rb-seal" style={{ width: 30, height: 36, fontSize: 11 }}>
                  財<br />務
                </div>
                <div>
                  <p className="font-extrabold text-sm tracking-wide">FINANZAS.</p>
                  <p className="text-[11px]" style={{ color: 'var(--ink3)' }}>
                    Todas las secciones · En vivo
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto rb-scroll grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-2.5 p-3 rounded-2xl text-left text-xs font-semibold transition-all"
                    style={
                      active
                        ? {
                            background: 'linear-gradient(145deg, rgba(224,53,79,0.8), rgba(181,18,44,0.45))',
                            color: '#fff',
                          }
                        : { background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink)' }
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Global Transaction Modal */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        editingTx={editingTx}
        defaultType={txDefaultType}
      />

      {/* Ray-B Floating Glass Toast */}
      {toast && (
        <div className="fixed bottom-24 lg:bottom-7 left-1/2 -translate-x-1/2 z-[60] pointer-events-none max-w-[calc(100vw-32px)]">
          <div
            className="rb-glass px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap flex items-center gap-2"
            style={{ background: 'var(--glass-strong)' }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                background:
                  toast.tone === 'error'
                    ? 'var(--bad)'
                    : toast.tone === 'info'
                      ? 'var(--blue)'
                      : 'var(--ok)',
              }}
            />
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}

export default App;
