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
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  RefreshCw,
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

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Resumen', shortLabel: 'Inicio', icon: LayoutDashboard },
  { id: 'transactions', label: 'Movimientos', shortLabel: 'Movs', icon: ArrowLeftRight },
  { id: 'bills', label: 'Por Pagar', shortLabel: 'Pagos', icon: CalendarClock },
  { id: 'incomes', label: 'Sueldos e Ingresos', shortLabel: 'Sueldos', icon: Briefcase },
  { id: 'accounts', label: 'Cuentas y Tarjetas', shortLabel: 'Cuentas', icon: Wallet },
  { id: 'budgets', label: 'Presupuestos', shortLabel: 'Topes', icon: Target },
  { id: 'debts', label: 'Deudas y Cobros', shortLabel: 'Deudas', icon: HandCoins },
  { id: 'goals', label: 'Metas de Ahorro', shortLabel: 'Metas', icon: Trophy },
  { id: 'reports', label: 'Reportes', shortLabel: 'Reportes', icon: BarChart3 },
  { id: 'settings', label: 'Nube y Ajustes', shortLabel: 'Ajustes', icon: Settings },
];

const AppShell: React.FC = () => {
  const { data, syncConfig, syncStatus, toast, updateSettings, syncNow } = useFinance();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const pendingBillsCount = data.bills.filter((b) => b.status === 'pending').length;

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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800/80 z-30">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white font-black text-base shadow-lg shadow-emerald-500/20">
            S/
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-base tracking-tight truncate">Control Finanzas</h1>
            <p className="text-[11px] text-slate-400 truncate">{data.settings.userName}</p>
          </div>
        </div>

        <div className="p-3">
          <button
            onClick={() => openNewTx('expense')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-md shadow-emerald-500/20 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Nuevo Movimiento
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'bills' && pendingBillsCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-500">
                    {pendingBillsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Sync Footer Status */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80">
          <button
            onClick={() => (syncConfig ? syncNow('auto') : setActiveTab('settings'))}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs hover:border-emerald-500/40 transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              {syncStatus === 'syncing' ? (
                <RefreshCw className="w-4 h-4 text-sky-500 animate-spin shrink-0" />
              ) : syncConfig ? (
                <Cloud className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                {syncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : syncConfig
                    ? syncStatus === 'error'
                      ? 'Error de nube'
                      : 'Nube activa'
                    : 'Conectar nube'}
              </span>
            </span>
            {syncConfig && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 safe-pt bg-white/85 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
            {/* Left: Mobile Logo / Month selector */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-1 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Menú"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Month Navigator */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1">
                <button
                  onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500"
                  aria-label="Mes anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedMonth(getCurrentMonthKey())}
                  className="px-2 sm:px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
                  title="Volver al mes actual"
                >
                  {formatMonthLabel(selectedMonth)}
                </button>
                <button
                  onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500"
                  aria-label="Mes siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Mobile/Tablet Cloud Sync Button */}
              <button
                onClick={() => (syncConfig ? syncNow('auto') : setActiveTab('settings'))}
                className={`p-2 rounded-xl border transition-colors ${
                  syncConfig
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-sky-500'
                }`}
                title={syncConfig ? 'Sincronizar ahora' : 'Configurar sincronización nube'}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : syncConfig ? (
                  <Cloud className="w-4 h-4" />
                ) : (
                  <CloudOff className="w-4 h-4" />
                )}
              </button>

              {/* Privacy Mode Toggle */}
              <button
                onClick={() => updateSettings({ privacyMode: !data.settings.privacyMode })}
                className={`p-2 rounded-xl border transition-colors ${
                  data.settings.privacyMode
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={data.settings.privacyMode ? 'Mostrar montos' : 'Ocultar montos (Privacidad)'}
              >
                {data.settings.privacyMode ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>

              {/* Theme Toggle */}
              <button
                onClick={() =>
                  updateSettings({ theme: data.settings.theme === 'dark' ? 'light' : 'dark' })
                }
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                title="Cambiar tema"
              >
                {data.settings.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              {/* Quick Add Button */}
              <button
                onClick={() => openNewTx('expense')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Registrar</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 py-5 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              selectedMonth={selectedMonth}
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

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 safe-pb">
        <div className="grid grid-cols-5 h-16">
          {[
            NAV_ITEMS[0], // Inicio
            NAV_ITEMS[1], // Movs
            NAV_ITEMS[2], // Pagos
            NAV_ITEMS[4], // Cuentas
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold relative ${
                  active ? 'text-emerald-500' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.shortLabel}</span>
                {item.id === 'bills' && pendingBillsCount > 0 && (
                  <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              ['incomes', 'budgets', 'debts', 'goals', 'reports', 'settings'].includes(activeTab)
                ? 'text-emerald-500'
                : 'text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>Más</span>
          </button>
        </div>
      </nav>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white font-black text-sm">
                  S/
                </div>
                <div>
                  <p className="font-bold text-sm">Control Finanzas</p>
                  <p className="text-[11px] text-slate-400">{data.settings.userName}</p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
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
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl text-sm font-medium ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.id === 'bills' && pendingBillsCount > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-500">
                        {pendingBillsCount}
                      </span>
                    )}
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:right-6 z-50 flex justify-center sm:justify-end pointer-events-none">
          <div
            className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold shadow-xl border backdrop-blur-md ${
              toast.tone === 'error'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
                : toast.tone === 'info'
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                  : 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
            }`}
          >
            {toast.text}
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
