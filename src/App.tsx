import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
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
  Moon,
  Grid2x2,
  X,
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Tv,
  Repeat,
  Zap,
  FileCheck2,
} from 'lucide-react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { NavTab, Transaction, TransactionType } from './types';
import { daysUntil, formatMonthLabel, getCurrentMonthKey, shiftMonth } from './utils/format';
import { useToday } from './utils/today';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { BillsView } from './components/BillsView';
import { IncomesView } from './components/IncomesView';
import { AccountsView } from './components/AccountsView';
import { BudgetsView } from './components/BudgetsView';
import { DebtsView } from './components/DebtsView';
import { GoalsView } from './components/GoalsView';
import { DocsView } from './components/DocsView';
import { docState } from './utils/docs';
import { paysAlone } from './utils/autopay';
import { TransactionModal } from './components/TransactionModal';
import { RecurringQuickModal, RecurringQuickMode } from './components/RecurringQuickModal';
import { QuickView } from './components/QuickView';

// Se descargan solo al abrirlas: los gráficos de Reportes pesan tanto como el resto de la página.
const ReportsView = lazy(() => import('./components/ReportsView').then((m) => ({ default: m.ReportsView })));
const SettingsSyncView = lazy(() =>
  import('./components/SettingsSyncView').then((m) => ({ default: m.SettingsSyncView }))
);

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Resumen', shortLabel: 'Inicio', icon: LayoutDashboard },
  { id: 'transactions', label: 'Movimientos', shortLabel: 'Movs', icon: ArrowLeftRight },
  { id: 'bills', label: 'Fijos y cuotas', shortLabel: 'Fijos', icon: CalendarClock },
  { id: 'incomes', label: 'Sueldos', shortLabel: 'Sueldos', icon: Briefcase },
  { id: 'accounts', label: 'Cuentas', shortLabel: 'Cuentas', icon: Wallet },
  { id: 'budgets', label: 'Presupuestos', shortLabel: 'Topes', icon: Target },
  { id: 'debts', label: 'Deudas', shortLabel: 'Deudas', icon: HandCoins },
  { id: 'goals', label: 'Metas', shortLabel: 'Metas', icon: Trophy },
  { id: 'docs', label: 'Documentos', shortLabel: 'Docs', icon: FileCheck2 },
  { id: 'reports', label: 'Reportes', shortLabel: 'Reportes', icon: BarChart3 },
];

/** En el celular se abre directo en el registro rápido. En tablet y PC, siempre la versión completa. */
const startsQuick = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 700;

/** Se lee al cargar: la entrada (/acceso.js) limpia la dirección antes de mostrar la página. */
const opensDocs = window.location.hash === '#documentos';
/** El botón «+ Gasto» del círculo abre directo el registro con /finanzas/#gasto */
const opensExpense = window.location.hash === '#gasto';

const AppShell: React.FC = () => {
  const { data, ready, accounts, syncStatus, lastSyncedAt, toast, updateSettings, syncNow } = useFinance();

  // El círculo abre directo en Documentos con /finanzas/#documentos
  const [activeTab, setActiveTab] = useState<NavTab>(() => (opensDocs ? 'docs' : 'dashboard'));
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [txModalOpen, setTxModalOpen] = useState(() => opensExpense && !startsQuick());
  const [txDefaultType, setTxDefaultType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [recurringMode, setRecurringMode] = useState<RecurringQuickMode>('expense');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAddSheetOpen, setMobileAddSheetOpen] = useState(false);
  const [quick, setQuick] = useState(() => startsQuick() && !opensDocs);

  // Si la página queda abierta al cambiar de mes o de año, pasa sola al mes nuevo.
  const today = useToday();
  const thisMonth = today.slice(0, 7);
  const lastMonthRef = useRef(thisMonth);
  useEffect(() => {
    const before = lastMonthRef.current;
    lastMonthRef.current = thisMonth;
    if (before !== thisMonth) setSelectedMonth((m) => (m === before ? thisMonth : m));
  }, [thisMonth]);

  const isCurrentMonth = selectedMonth === thisMonth;

  // Solo avisa de lo urgente: vencido o que vence en 3 días.
  const urgentBillsCount = data.bills.filter((b) => b.status === 'pending' && !paysAlone(b) && daysUntil(b.dueDate) <= 3).length;
  const docsDue = (data.documents || []).filter((d) => docState(d, today) !== 'ok').length;
  const alerts: Partial<Record<NavTab, number>> = { bills: urgentBillsCount, docs: docsDue };
  const isLight = data.settings.theme === 'light';

  const openNewTx = (type: TransactionType = 'expense') => {
    setEditingTx(null);
    setTxDefaultType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  const openRecurringQuick = (mode: RecurringQuickMode) => {
    setRecurringMode(mode);
    setRecurringModalOpen(true);
  };

  // Hasta tener los datos no se muestra ningún monto: un S/ 0.00 aquí no sería real.
  if (!ready) {
    const failed = syncStatus === 'error' || syncStatus === 'offline';
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-8 text-center">
        <div className="rb-bg" />
        <div className="relative rb-mark">S/</div>
        <p className="relative text-sm" role="status" style={{ color: 'var(--ink2)' }}>
          {failed ? 'No se pudieron cargar tus datos. Están guardados en la nube; revisa tu conexión.' : 'Cargando tus datos…'}
        </p>
        {failed && (
          <button type="button" className="relative rb-btn h-11 px-6" onClick={() => syncNow('auto', false)}>
            Reintentar
          </button>
        )}
      </div>
    );
  }

  const toastBox = toast && (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] pointer-events-none max-w-[calc(100vw-32px)]">
      <div
        className="rb-glass relative px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap flex items-center gap-2"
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
  );

  if (quick) {
    return (
      <>
        <QuickView startType={opensExpense ? 'expense' : null} onOpenFull={() => setQuick(false)} />
        {toastBox}
      </>
    );
  }

  return (
    <div className="min-h-screen relative flex flex-col">
      {/* Subtle ambient architectural backdrop */}
      <div className="rb-bg" />

      {/* STICKY UNIFIED TOP COMMAND BAR (Finance-First Architecture: Mercury / Monarch / Copilot style) */}
      <header
        className="sticky top-0 z-30 w-full"
        style={{
          // En el iPhone la página llega hasta arriba: el menú empieza debajo de la hora y la batería
          paddingTop: 'env(safe-area-inset-top, 0px)',
          background: 'var(--glass)',
          backdropFilter: 'blur(20px) saturate(1.3)',
          WebkitBackdropFilter: 'blur(20px) saturate(1.3)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        {/* Top Row: Brand + Month Picker (desktop) + Global Controls */}
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2.5">
          {/* Left: Return to acyz.space + Brand + Live status */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <a
              href="/"
              className="hidden md:inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-semibold transition-colors hover:bg-white/10"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
              title="Volver a acyz.space"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>acyz.space</span>
            </a>

            <button
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 text-left shrink-0"
            >
              <div className="rb-mark">S/</div>
              <div className="leading-tight">
                <div className="font-extrabold text-[15px] tracking-tight flex items-center gap-1">
                  <span className="hidden sm:inline">Control Finanzas</span>
                  <span className="sm:hidden">Finanzas</span>
                  <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: 'var(--hanko-hi)' }} />
                </div>
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink3)' }}>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${syncStatus === 'synced' ? 'rb-live-dot' : ''}`}
                    style={{
                      background:
                        syncStatus === 'error'
                          ? 'var(--bad)'
                          : syncStatus === 'offline'
                            ? 'var(--warn)'
                            : 'var(--ok)',
                    }}
                  />
                  <span>
                    {syncStatus === 'syncing'
                      ? 'Guardando...'
                      : syncStatus === 'offline'
                        ? 'Sin conexión'
                        : 'En vivo'}
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Center (Desktop/Tablet): Month Switcher */}
          <div className="hidden md:flex items-center gap-1.5">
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
                className="px-3 text-[13px] font-bold whitespace-nowrap"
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
            {!isCurrentMonth && (
              <button
                onClick={() => setSelectedMonth(getCurrentMonthKey())}
                className="rb-btn-ghost h-8 px-3 text-[11px]"
              >
                Hoy
              </button>
            )}
          </div>

          {/* Right: Sync, Privacy, Theme, Settings, Primary CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href="/"
              className="md:hidden inline-flex items-center gap-1 h-9 px-2.5 rounded-full text-[11px] font-semibold"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
              aria-label="Volver a acyz.space"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Inicio</span>
            </a>

            <button
              onClick={() => syncNow('pull', false)}
              className="hidden md:flex w-9 h-9 rounded-full items-center justify-center transition-colors hover:bg-white/10"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ok)' }}
              title={
                lastSyncedAt
                  ? `Última sincronización: ${new Date(lastSyncedAt).toLocaleTimeString('es-PE')}`
                  : 'Actualizar desde la nube'
              }
            >
              <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => {
                setQuick(true);
                window.scrollTo(0, 0);
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center transition-colors"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--hanko-hi)' }}
              title="Registro rápido"
              aria-label="Registro rápido"
            >
              <Zap className="w-4 h-4" />
            </button>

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

            <button
              onClick={() => updateSettings({ theme: isLight ? 'dark' : 'light' })}
              className="w-9 h-9 rounded-full flex items-center justify-center transition-colors"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
              title="Cambiar modo claro / oscuro"
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className="hidden md:flex w-9 h-9 rounded-full items-center justify-center transition-colors"
              style={{
                background: activeTab === 'settings' ? 'var(--ink)' : 'var(--glass2)',
                color: activeTab === 'settings' ? 'var(--bg-base)' : 'var(--ink2)',
                border: '1px solid var(--line)',
              }}
              title="Ajustes y Respaldos"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button onClick={() => openNewTx('expense')} className="hidden md:inline-flex rb-btn h-9 px-3.5 text-[13px]" title="Nuevo Movimiento" aria-label="Nuevo Movimiento">
              <Plus className="w-4 h-4" />
              <span className="hidden lg:inline">Nuevo Movimiento</span>
            </button>
          </div>
        </div>

        {/* Mobile Row 2: Comfortable Month Switcher + Sync */}
        <div
          className="md:hidden px-4 h-11 flex items-center justify-between gap-2"
          style={{ borderTop: '1px solid var(--line)' }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-full"
              style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
            >
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="w-8 h-7 rounded-full flex items-center justify-center"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSelectedMonth(getCurrentMonthKey())}
                className="px-2.5 text-xs font-bold whitespace-nowrap"
              >
                {formatMonthLabel(selectedMonth)}
              </button>
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="w-8 h-7 rounded-full flex items-center justify-center"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            {!isCurrentMonth && (
              <button
                onClick={() => setSelectedMonth(getCurrentMonthKey())}
                className="h-7 px-2.5 rounded-full text-[11px] font-bold"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink2)' }}
              >
                Hoy
              </button>
            )}
          </div>
          <button
            onClick={() => syncNow('pull', false)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[11px] font-semibold"
            style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ok)' }}
            aria-label="Sincronizar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {/* Desktop / Tablet Horizontal Module Navigation Bar */}
        <div
          className="hidden md:block"
          style={{ borderTop: '1px solid var(--line)' }}
        >
          <nav className="max-w-[1360px] mx-auto px-4 sm:px-6 h-12 flex items-center gap-1 overflow-x-auto rb-scroll-hide">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  data-active={active ? 'true' : 'false'}
                  className="rb-top-tab"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {!!alerts[item.id] && (
                    <span
                      className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold grid place-items-center text-white"
                      style={{ background: 'var(--hanko)' }}
                    >
                      {alerts[item.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* MAIN CONTENT CANVAS (Single clean page scroll, centered max-w-1360px, ZERO clipping!) */}
      <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6 pb-28 md:pb-12">
        {activeTab === 'dashboard' && (
          <DashboardView
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onNavigate={setActiveTab}
            onOpenNewTx={openNewTx}
            onOpenRecurring={openRecurringQuick}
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
        {activeTab === 'docs' && <DocsView />}
        <Suspense fallback={<p className="text-sm py-10 text-center" style={{ color: 'var(--ink2)' }}>Cargando…</p>}>
          {activeTab === 'reports' && <ReportsView selectedMonth={selectedMonth} />}
          {activeTab === 'settings' && <SettingsSyncView />}
        </Suspense>
      </main>

      {/* MOBILE BOTTOM NAVIGATION BAR WITH CENTER QUICK-ADD FAB (Best Mobile Fintech Pattern) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 safe-pb"
        style={{
          background: 'var(--glass-strong)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid var(--line)',
        }}
      >
        <div className="grid grid-cols-5 h-16 items-center px-2">
          {[NAV_ITEMS[0], NAV_ITEMS[1]].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
                style={{ color: active ? 'var(--hanko-hi)' : 'var(--ink3)' }}
              >
                <Icon className="w-5 h-5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}

          {/* Center Crimson Action Button (Opens Thumb-Friendly Action Sheet) */}
          <div className="flex justify-center">
            <button
              onClick={() => setMobileAddSheetOpen(true)}
              className="rb-btn w-12 h-12 p-0 -mt-5 shadow-xl"
              aria-label="Registrar rápido"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <button
            onClick={() => setActiveTab('bills')}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold relative"
            style={{ color: activeTab === 'bills' ? 'var(--hanko-hi)' : 'var(--ink3)' }}
          >
            <CalendarClock className="w-5 h-5" />
            <span>Pagos</span>
            {urgentBillsCount > 0 && (
              <span
                className="absolute top-1 right-5 w-2 h-2 rounded-full"
                style={{ background: 'var(--hanko-hi)' }}
              />
            )}
          </button>

          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
            style={{
              color: ['incomes', 'accounts', 'budgets', 'debts', 'goals', 'reports', 'settings'].includes(activeTab)
                ? 'var(--hanko-hi)'
                : 'var(--ink3)',
            }}
          >
            <Grid2x2 className="w-5 h-5" />
            <span>Menú</span>
          </button>
        </div>
      </nav>

      {/* MOBILE QUICK-ADD ACTION SHEET (Thumb-friendly 5 options) */}
      {mobileAddSheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end justify-center p-3"
          style={{ background: 'rgba(8,9,7,0.68)', backdropFilter: 'blur(8px)' }}
          onClick={() => setMobileAddSheetOpen(false)}
        >
          <div
            className="rb-glass relative w-full max-w-md rounded-[26px] p-4 space-y-2.5"
            style={{ background: 'var(--glass-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2" style={{ borderBottom: '1px solid var(--line)' }}>
              <span className="font-bold text-sm">Registrar rápido</span>
              <button
                onClick={() => setMobileAddSheetOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={() => { setMobileAddSheetOpen(false); openNewTx('expense'); }}
              className="w-full flex items-center gap-3 p-3.5 rounded-2xl text-left font-bold text-sm"
              style={{ background: 'var(--bad-bg)', border: '1px solid rgba(255,138,154,0.28)', color: 'var(--bad)' }}
            >
              <TrendingDown className="w-5 h-5 shrink-0" />
              <span>Nuevo Gasto</span>
            </button>
            <button
              onClick={() => { setMobileAddSheetOpen(false); openNewTx('income'); }}
              className="w-full flex items-center gap-3 p-3.5 rounded-2xl text-left font-bold text-sm"
              style={{ background: 'var(--ok-bg)', border: '1px solid rgba(127,209,168,0.28)', color: 'var(--ok)' }}
            >
              <TrendingUp className="w-5 h-5 shrink-0" />
              <span>Nuevo Ingreso</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { setMobileAddSheetOpen(false); openRecurringQuick('expense'); }}
                className="flex flex-col items-start gap-1 p-3.5 rounded-2xl text-left text-xs font-bold"
                style={{ background: 'var(--warn-bg)', border: '1px solid rgba(240,184,102,0.32)', color: 'var(--warn)' }}
              >
                <Tv className="w-4 h-4" />
                <span>Gasto Fijo / Netflix</span>
              </button>
              <button
                onClick={() => { setMobileAddSheetOpen(false); openRecurringQuick('income'); }}
                className="flex flex-col items-start gap-1 p-3.5 rounded-2xl text-left text-xs font-bold"
                style={{ background: 'var(--blue-bg)', border: '1px solid rgba(157,184,240,0.32)', color: 'var(--blue)' }}
              >
                <Repeat className="w-4 h-4" />
                <span>Ingreso Recurrente</span>
              </button>
            </div>
            {accounts.length > 1 && (
              <button
                onClick={() => { setMobileAddSheetOpen(false); openNewTx('transfer'); }}
                className="w-full flex items-center gap-3 p-3 rounded-2xl text-left font-semibold text-sm"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span>Transferir / Pagar Tarjeta</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* MOBILE ALL-MODULES SHEET */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end justify-center p-3"
          style={{ background: 'rgba(8,9,7,0.65)', backdropFilter: 'blur(8px)' }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="rb-glass relative w-full max-w-md max-h-[82vh] rounded-[26px] overflow-hidden flex flex-col"
            style={{ background: 'var(--glass-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-4 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <span className="font-bold text-sm">Módulos de Finanzas</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--glass2)', border: '1px solid var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 overflow-y-auto grid grid-cols-2 gap-2">
              {[...NAV_ITEMS, { id: 'settings' as NavTab, label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings }].map(
                (item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className="flex items-center gap-2.5 p-3 rounded-2xl text-left text-xs font-semibold"
                      style={
                        active
                          ? { background: 'var(--hanko)', color: '#fff' }
                          : { background: 'var(--glass2)', border: '1px solid var(--line)', color: 'var(--ink)' }
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.id === 'docs' && docsDue > 0 && (
                        <span className="w-2 h-2 rounded-full shrink-0 ml-auto" style={{ background: 'var(--hanko-hi)' }} />
                      )}
                    </button>
                  );
                }
              )}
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

      {/* Global Recurring Income & Subscriptions Quick Modal */}
      <RecurringQuickModal
        open={recurringModalOpen}
        mode={recurringMode}
        onClose={() => setRecurringModalOpen(false)}
      />

      {toastBox}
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
