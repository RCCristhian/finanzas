import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import {
  Account,
  AppSettings,
  Bill,
  Budget,
  Category,
  Currency,
  Debt,
  Doc,
  FinanceData,
  IncomeFrequency,
  IncomeSource,
  SavingsGoal,
  SyncStatus,
  Transaction,
} from '../types';
import { createDemoData, createInitialData } from '../data/defaults';
import {
  addPeriodToDate,
  convertCurrency,
  generateId,
  getTodayISO,
  roundMoney,
} from '../utils/format';
import {
  DEFAULT_ROOM_ID,
  getActiveRoomId,
  pullLiveCloud,
  pushLiveCloud,
  setActiveRoomId,
} from '../services/liveSync';
import { accountsInUse } from '../utils/accounts';
import { applyOps, QuickOp, readOps, writeOps } from '../utils/quickOps';
import { advanceBill, settleBills } from '../utils/autopay';
import { activateSalaries, settleSalaries } from '../utils/salary';
import { useToday } from '../utils/today';
import { addRaybPart, raybInUsd, settleRayb } from '../utils/raybAuto';
import { RaybPart, readRaybParts } from '../services/rayb';
import { hasContent, mergeData, sameData } from '../utils/merge';
import { withGas } from '../utils/categories';

const STORAGE_KEY = 'cf_finance_data_v4';

function applyTransactionToAccounts(
  accounts: Account[],
  tx: Transaction,
  multiplier: 1 | -1
): Account[] {
  return accounts.map((acc) => {
    if (tx.type === 'expense' && acc.id === tx.accountId) {
      const delta = acc.type === 'credit_card' ? tx.amount * multiplier : -tx.amount * multiplier;
      return { ...acc, balance: roundMoney(acc.balance + delta) };
    }
    if (tx.type === 'income' && acc.id === tx.accountId) {
      const delta = acc.type === 'credit_card' ? -tx.amount * multiplier : tx.amount * multiplier;
      return { ...acc, balance: roundMoney(acc.balance + delta) };
    }
    if (tx.type === 'transfer') {
      if (acc.id === tx.accountId) {
        const delta = acc.type === 'credit_card' ? tx.amount * multiplier : -tx.amount * multiplier;
        return { ...acc, balance: roundMoney(acc.balance + delta) };
      }
      if (acc.id === tx.toAccountId) {
        const destAmt = tx.toAmount ?? tx.amount;
        const delta = acc.type === 'credit_card' ? -destAmt * multiplier : destAmt * multiplier;
        return { ...acc, balance: roundMoney(acc.balance + delta) };
      }
    }
    return acc;
  });
}

/** Un movimiento se guarda en la moneda de su cuenta: S/ 10 y $ 10 no son lo mismo. */
function amountInAccount(amount: number, from: Currency, account: Account | undefined, settings: AppSettings): number {
  return roundMoney(account ? convertCurrency(amount, from, account.currency, settings) : amount);
}

function hydrateData(incoming: Partial<FinanceData> | null): FinanceData {
  // Always start completely clean at S/ 0.00
  const base = createInitialData();
  if (!incoming) return base;
  return {
    ...base,
    ...incoming,
    settings: {
      ...base.settings,
      ...(incoming.settings || {}),
      ratesPerUsd: {
        ...base.settings.ratesPerUsd,
        ...(incoming.settings?.ratesPerUsd || {}),
      },
    },
    accounts: incoming.accounts || base.accounts,
    categories: withGas(incoming.categories?.length ? incoming.categories : base.categories),
    transactions: incoming.transactions || [],
    bills: incoming.bills || [],
    incomeSources: incoming.incomeSources || [],
    budgets: incoming.budgets || [],
    debts: incoming.debts || [],
    goals: incoming.goals || [],
    documents: incoming.documents || [],
  };
}

/** Lista de espera del registro rápido (ver utils/quickOps.ts) */
const QUICK_KEY = `${STORAGE_KEY}_rapido`;
/** Lo último que este equipo y la nube tuvieron igual, y lo último que se envió (ver utils/merge.ts) */
const BASE_KEY = `${STORAGE_KEY}_base`;
const SENT_KEY = `${STORAGE_KEY}_enviado`;

function readCopy(key: string): FinanceData | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? hydrateData(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeCopy(key: string, data: FinanceData | null): void {
  try {
    if (data) localStorage.setItem(key, JSON.stringify(data));
    else localStorage.removeItem(key);
  } catch {
    // sin espacio en el equipo
  }
}

function loadLocalData(): { data: FinanceData; hadLocal: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: createInitialData(), hadLocal: false };
    const parsed = JSON.parse(raw) as Partial<FinanceData>;
    return { data: hydrateData(parsed), hadLocal: true };
  } catch {
    return { data: createInitialData(), hadLocal: false };
  }
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface FinanceContextValue {
  data: FinanceData;
  /** Solo las cuentas que se usan: con una sola, la página no pregunta por la cuenta. */
  accounts: Account[];
  roomId: string;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  toast: ToastMessage | null;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;

  // Transactions
  /** Con id fijo, el mismo movimiento no se agrega dos veces. */
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }) => Transaction;
  updateTransaction: (tx: Transaction) => void;
  /** Une un ingreso con un sueldo o ingreso fijo: uno que ya existe, o uno nuevo con la frecuencia dada. */
  repeatIncome: (txId: string, repeat: { sourceId: string } | { frequency: IncomeFrequency }) => void;
  deleteTransaction: (id: string) => void;

  // Registro rápido
  /** Falso solo cuando este equipo todavía no ha cargado nunca los datos. */
  ready: boolean;
  /** Cuántos registros rápidos faltan subir a la nube. */
  quickPending: number;
  quickAdd: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  quickUndo: (id: string) => void;

  // Accounts
  saveAccount: (acc: Omit<Account, 'id'> & { id?: string }) => void;
  deleteAccount: (id: string) => void;
  reconcileAccount: (id: string, exactBalance: number) => void;

  // Bills
  saveBill: (bill: Omit<Bill, 'id' | 'paidHistory'> & { id?: string; paidHistory?: Bill['paidHistory'] }) => void;
  deleteBill: (id: string) => void;
  payBill: (billId: string, paidAmount: number, accountId: string, date?: string) => void;
  unmarkBillPaid: (billId: string) => void;

  // Income Sources
  saveIncomeSource: (src: Omit<IncomeSource, 'id'> & { id?: string }) => void;
  deleteIncomeSource: (id: string) => void;
  receiveIncomeSource: (sourceId: string, actualAmount?: number, accountId?: string, date?: string) => void;

  // Budgets
  saveBudget: (budget: Omit<Budget, 'id'> & { id?: string }) => void;
  deleteBudget: (id: string) => void;

  // Debts
  saveDebt: (debt: Omit<Debt, 'id' | 'payments'> & { id?: string; payments?: Debt['payments'] }) => void;
  deleteDebt: (id: string) => void;
  recordDebtPayment: (debtId: string, amount: number, accountId: string, date: string, note?: string, createTx?: boolean) => void;

  // Goals
  saveGoal: (goal: Omit<SavingsGoal, 'id'> & { id?: string }) => void;
  deleteGoal: (id: string) => void;
  contributeToGoal: (goalId: string, amount: number, accountId?: string, date?: string) => void;

  // Garantías y documentos
  saveDoc: (doc: Omit<Doc, 'id'> & { id?: string }) => void;
  deleteDoc: (id: string) => void;

  // Categories
  saveCategory: (cat: Omit<Category, 'id'> & { id?: string }) => void;
  deleteCategory: (id: string) => void;

  // Settings & Data management
  updateSettings: (patch: Partial<AppSettings>) => void;
  /** Tu parte de Ray-B. Vacío mientras se consulta. */
  raybParts: RaybPart[] | null;
  raybFailed: boolean;
  addRayb: (part: RaybPart) => void;
  /** Pasa a dólares un retiro que se había sumado en soles. */
  raybToUsd: (txId: string) => void;
  loadDemoDataset: () => void;
  resetAllData: () => void;
  importFullData: (incoming: FinanceData) => void;

  // Live Cloud Sync
  syncNow: (direction?: 'auto' | 'push' | 'pull', silent?: boolean) => Promise<void>;
  changeRoomId: (newRoomId: string | null) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRef = useRef<{ data: FinanceData; hadLocal: boolean } | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadLocalData();
  }

  const [data, setData] = useState<FinanceData>(initialRef.current.data);
  const [roomId, setRoomId] = useState<string>(() => getActiveRoomId());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const roomRef = useRef(roomId);
  roomRef.current = roomId;
  const hadLocalRef = useRef(initialRef.current.hadLocal);
  const pushTimerRef = useRef<number | null>(null);
  const dirtyLocalRef = useRef(false);
  // Turno de sincronización: una pasada a la vez. Si se pide otra mientras tanto, va después.
  const turnRef = useRef(0);
  const againRef = useRef(false);
  const baseRef = useRef<FinanceData | null>(null);
  // Copia con la que se abrió, sin los registros rápidos que faltaban subir
  const startRef = useRef<FinanceData | null>(null);
  if (!startRef.current)
    startRef.current = applyOps(
      data,
      readOps(QUICK_KEY).flatMap((o) => ('add' in o ? [{ key: o.key, del: o.add.id }] : [])),
      applyTransactionToAccounts
    );
  const [quickPending, setQuickPending] = useState(() => readOps(QUICK_KEY).length);
  const saveOps = useCallback((ops: QuickOp[]) => {
    writeOps(QUICK_KEY, ops);
    setQuickPending(ops.length);
  }, []);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  // Apply light/dark Ray-B glass theme attribute on documentElement & body
  useEffect(() => {
    const isLight = data.settings.theme === 'light';
    document.documentElement.setAttribute('data-glass', isLight ? 'light' : 'dark');
    document.body.setAttribute('data-glass', isLight ? 'light' : 'dark');
    if (isLight) {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }, [data.settings.theme]);

  const mutateData = useCallback((updater: (prev: FinanceData) => FinanceData) => {
    // Sin haber cargado los datos no se cambia nada: se estaría guardando una página en blanco.
    if (!hadLocalRef.current) {
      notify('Espera a que carguen tus datos', 'info');
      return;
    }
    dirtyLocalRef.current = true;
    // Desde aquí se sube el documento completo, que ya incluye los registros rápidos.
    saveOps([]);
    setData((prev) => {
      const next: FinanceData = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  }, [notify, saveOps]);

  const syncNowRef = useRef<((direction?: 'auto' | 'push' | 'pull', silent?: boolean) => Promise<void>) | null>(null);
  const syncNow = useCallback(
    async (direction: 'auto' | 'push' | 'pull' = 'auto', silent = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      if (turnRef.current && Date.now() - turnRef.current < 20000) {
        if (direction !== 'auto' || readOps(QUICK_KEY).length) againRef.current = true;
        return;
      }
      const turn = Date.now();
      turnRef.current = turn;

      if (!silent) setSyncStatus('syncing');
      setSyncError(null);

      const setBase = (next: FinanceData) => {
        baseRef.current = next;
        writeCopy(BASE_KEY, next);
        writeCopy(SENT_KEY, null);
      };
      // Deja en la página lo que quedó en la nube. Lo que se haya tocado mientras tanto se conserva y va en otra pasada.
      const adopt = (from: FinanceData, next: FinanceData) => {
        const now = dataRef.current;
        const clean = sameData(now, from);
        dirtyLocalRef.current = !clean;
        if (!clean) againRef.current = true;
        if (clean && sameData(now, next) && now.updatedAt === next.updatedAt) return;
        setData((prev) => {
          const out = sameData(prev, from) ? next : mergeData(from, prev, next, applyTransactionToAccounts);
          writeCopy(STORAGE_KEY, out);
          return out;
        });
      };

      try {
        const currentRoom = roomRef.current;
        const cloud = await pullLiveCloud(currentRoom);
        if (turnRef.current !== turn) return;

        if (!cloud) {
          // La nube no tiene nada. Solo se escribe si aquí hay datos; nunca una página en blanco.
          if (!(hasContent(dataRef.current) || currentRoom !== DEFAULT_ROOM_ID)) throw new Error('No se encontraron tus datos en la nube');
          const sent = dataRef.current;
          const syncedAt = await pushLiveCloud(sent, currentRoom);
          hadLocalRef.current = true;
          setBase(sent);
          adopt(sent, sent);
          saveOps([]);
          setLastSyncedAt(syncedAt);
          setSyncStatus('synced');
          return;
        }

        const remote = hydrateData(cloud);
        if (!hadLocalRef.current) {
          // Equipo sin datos guardados: se queda con los de la nube
          hadLocalRef.current = true;
          setBase(remote);
          adopt(dataRef.current, remote);
        } else {
          const ops = readOps(QUICK_KEY);
          const before = dataRef.current;
          const local = applyOps(before, ops, applyTransactionToAccounts);
          const sentCopy = readCopy(SENT_KEY);
          // Si la nube ya tiene lo último que se envió, aunque no llegó la respuesta, se parte de ahí
          let base = sentCopy && sentCopy.updatedAt === remote.updatedAt ? sentCopy : baseRef.current || readCopy(BASE_KEY);
          if (!base) {
            // Primera vez con esta versión: lo guardado en el equipo, salvo que tenga algo sin subir
            const start = startRef.current || before;
            base = hasContent(start) && new Date(start.updatedAt || 0).getTime() > new Date(remote.updatedAt || 0).getTime() + 300 ? remote : start;
          }
          // La nube contestó con una copia anterior a la que ya se tenía: manda lo de este equipo
          const time0 = (d: FinanceData) => new Date(d.updatedAt || 0).getTime();
          if (time0(remote) < time0(base)) base = remote;
          const merged = sameData(local, base) ? remote : mergeData(base, local, remote, applyTransactionToAccounts);
          if (sameData(merged, remote)) {
            setBase(remote);
            adopt(before, remote);
          } else {
            const time = Math.max(Date.now(), new Date(remote.updatedAt || 0).getTime() + 1);
            const sent = { ...merged, updatedAt: new Date(time).toISOString() };
            writeCopy(SENT_KEY, sent);
            await pushLiveCloud(sent, currentRoom);
            if (turnRef.current !== turn) return;
            setBase(sent);
            adopt(before, sent);
          }
          const done = new Set(ops.map((o) => o.key));
          if (ops.length) saveOps(readOps(QUICK_KEY).filter((o) => !done.has(o.key)));
        }
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
        if (direction === 'pull' && !silent) notify('Sincronizado con la nube');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error de sincronización';
        setSyncError(msg);
        setSyncStatus('error');
      } finally {
        if (turnRef.current === turn) {
          turnRef.current = 0;
          if (againRef.current) {
            againRef.current = false;
            window.setTimeout(() => syncNowRef.current?.('auto', true), 50);
          }
        }
      }
    },
    [notify, saveOps]
  );
  syncNowRef.current = syncNow;

  const pushQuickOp = useCallback(
    (op: QuickOp) => {
      if (!hadLocalRef.current) return;
      if (dirtyLocalRef.current) {
        mutateData((prev) => applyOps(prev, [op], applyTransactionToAccounts));
        return;
      }
      saveOps([...readOps(QUICK_KEY), op]);
      setData((prev) => {
        // Conserva updatedAt: la fecha nueva se pone al sumarlo a la nube.
        const next = applyOps(prev, [op], applyTransactionToAccounts);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // sin espacio en el equipo
        }
        return next;
      });
      void syncNow('auto', true);
    },
    [mutateData, saveOps, syncNow]
  );

  const quickAdd = useCallback(
    (txInput: Omit<Transaction, 'id' | 'createdAt'>): Transaction => {
      const tx: Transaction = { ...txInput, id: generateId('tx'), createdAt: new Date().toISOString() };
      pushQuickOp({ key: `add:${tx.id}`, add: tx });
      return tx;
    },
    [pushQuickOp]
  );

  const quickUndo = useCallback(
    (id: string) => {
      pushQuickOp({ key: `del:${id}`, del: id });
      notify('Listo, no se guardó', 'info');
    },
    [pushQuickOp, notify]
  );

  // Automatic push after any local change (600ms debounce)
  const isFirstRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (!dirtyLocalRef.current) return;
    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    setSyncStatus('syncing');
    pushTimerRef.current = window.setTimeout(() => {
      syncNow('push', true);
    }, 650);

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [data.updatedAt, syncNow]);

  // Sueldos y suscripciones automáticos: se agregan al abrir, con los datos de la nube ya cargados, y también si cambia el día
  const today = useToday();

  // Tu parte de Ray-B: se consulta al abrir, al volver a la página y cada 5 minutos
  const [raybParts, setRaybParts] = useState<RaybPart[] | null>(null);
  const [raybFailed, setRaybFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      readRaybParts().then(
        (list) => {
          if (!alive) return;
          setRaybParts(list);
          setRaybFailed(false);
        },
        () => alive && setRaybFailed(true)
      );
    };
    load();
    const timer = window.setInterval(load, 300000);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);

  useEffect(() => {
    if (!lastSyncedAt || syncStatus !== 'synced') return;
    const settle = (d: FinanceData) => {
      const out = settleBills(settleSalaries(activateSalaries(d), today, applyTransactionToAccounts), today, applyTransactionToAccounts);
      return raybParts ? settleRayb(out, raybParts, today, applyTransactionToAccounts) : out;
    };
    const before = dataRef.current;
    const after = settle(before);
    if (after === before) return;
    mutateData(settle);
    const added = after.transactions.filter((t) => !before.transactions.some((b) => b.id === t.id));
    const paid = added.filter((t) => t.type === 'expense').map((t) => t.description.replace('Pago: ', ''));
    const rayb = added.filter((t) => t.id.startsWith('rayb_'));
    const said = [
      added.length > paid.length + rayb.length ? 'Tu sueldo se agregó solo' : '',
      rayb.length ? (rayb.length === 1 ? `${rayb[0].description} se sumó solo` : `${rayb.length} retiros de Ray-B se sumaron solos`) : '',
      before.transactions.some((t) => t.id.startsWith('rayb_') && !after.transactions.some((a) => a.id === t.id)) ? 'Se quitó un retiro que desmarcaste en Ray-B' : '',
      paid.length ? (paid.length === 1 ? `${paid[0]} se pagó solo` : `${paid.length} pagos se descontaron solos`) : '',
    ].filter(Boolean);
    if (said.length) notify(said.join(' · '));
  }, [data.incomeSources, data.bills, raybParts, today, lastSyncedAt, syncStatus, mutateData, notify]);

  // Initial pull + live background polling every 8s + pull on tab focus
  useEffect(() => {
    syncNow('auto', false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncNow('auto', true);
      }
    }, 8000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow('auto', true);
      }
    };
    const onOnline = () => syncNow('auto', false);
    const onOffline = () => setSyncStatus('offline');

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncNow]);

  const changeRoomId = useCallback(
    async (newRoomId: string | null) => {
      const nextRoom = setActiveRoomId(newRoomId);
      setRoomId(nextRoom);
      roomRef.current = nextRoom;
      hadLocalRef.current = false;
      dirtyLocalRef.current = false;
      baseRef.current = null;
      writeCopy(BASE_KEY, null);
      writeCopy(SENT_KEY, null);
      turnRef.current = 0;
      await syncNow('auto', false);
      notify(`Espacio en vivo cambiado a "${nextRoom}"`);
    },
    [syncNow, notify]
  );

  // --- CRUD Actions ---
  const addTransaction = useCallback(
    (txInput: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }): Transaction => {
      const tx: Transaction = {
        ...txInput,
        id: txInput.id || generateId('tx'),
        createdAt: new Date().toISOString(),
      };
      mutateData((prev) =>
        prev.transactions.some((t) => t.id === tx.id)
          ? prev
          : {
              ...prev,
              accounts: applyTransactionToAccounts(prev.accounts, tx, 1),
              transactions: [tx, ...prev.transactions],
            }
      );
      return tx;
    },
    [mutateData]
  );

  const repeatIncome = useCallback(
    (txId: string, repeat: { sourceId: string } | { frequency: IncomeFrequency }) => {
      const newId = generateId('inc');
      mutateData((prev) => {
        const tx = prev.transactions.find((t) => t.id === txId);
        if (!tx || tx.type !== 'income') return prev;
        const sourceId = 'sourceId' in repeat ? repeat.sourceId : newId;
        const day = Number(tx.date.slice(8, 10)) || 30;
        const latest = (d?: string) => (d && d > tx.date ? d : tx.date);
        return {
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === txId ? { ...t, incomeSourceId: sourceId } : t)),
          incomeSources:
            'sourceId' in repeat
              ? prev.incomeSources.map((s) =>
                  s.id === sourceId ? { ...s, lastReceivedDate: latest(s.lastReceivedDate) } : s
                )
              : [
                  ...prev.incomeSources,
                  {
                    id: newId,
                    name: tx.description,
                    amount: tx.amount,
                    currency: tx.currency,
                    categoryId: tx.categoryId,
                    accountId: tx.accountId,
                    frequency: repeat.frequency,
                    payDays: repeat.frequency === 'biweekly' ? [15, 30] : [day],
                    active: true,
                    lastReceivedDate: tx.date,
                  },
                ],
        };
      });
    },
    [mutateData]
  );

  const addRayb = useCallback(
    (part: RaybPart) => mutateData((prev) => addRaybPart(prev, part, today, applyTransactionToAccounts)),
    [mutateData, today]
  );

  const raybToUsd = useCallback(
    (txId: string) => {
      mutateData((prev) => raybInUsd(prev, txId, applyTransactionToAccounts));
      notify('Ahora está en dólares. Cámbialo a soles cuando quieras');
    },
    [mutateData, notify]
  );

  const updateTransaction = useCallback(
    (updated: Transaction) => {
      mutateData((prev) => {
        const existing = prev.transactions.find((t) => t.id === updated.id);
        let accounts = prev.accounts;
        if (existing) {
          accounts = applyTransactionToAccounts(accounts, existing, -1);
        }
        accounts = applyTransactionToAccounts(accounts, updated, 1);
        return {
          ...prev,
          accounts,
          transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
        };
      });
      notify('Movimiento actualizado y guardado en la nube');
    },
    [mutateData, notify]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      mutateData((prev) => {
        // Si era un ingreso en dólares ya cambiado, se va también su cambio
        const gone = prev.transactions.filter((t) => t.id === id || t.exchangeOf === id);
        const accounts = gone.reduce((acc, t) => applyTransactionToAccounts(acc, t, -1), prev.accounts);
        return {
          ...prev,
          accounts,
          transactions: prev.transactions.filter((t) => !gone.includes(t)),
          // Un retiro de Ray-B eliminado a propósito no vuelve a sumarse solo
          settings: id.startsWith('rayb_')
            ? { ...prev.settings, raybSkip: [...new Set([...(prev.settings.raybSkip || []), id.slice(5)])] }
            : prev.settings,
        };
      });
      notify('Movimiento eliminado y saldo recalculado', 'info');
    },
    [mutateData, notify]
  );

  const saveAccount = useCallback(
    (accInput: Omit<Account, 'id'> & { id?: string }) => {
      mutateData((prev) => {
        if (accInput.id) {
          return {
            ...prev,
            accounts: prev.accounts.map((a) =>
              a.id === accInput.id ? { ...a, ...accInput, id: accInput.id } : a
            ),
          };
        }
        const created: Account = { ...accInput, id: generateId('acc') };
        return { ...prev, accounts: [...prev.accounts, created] };
      });
      notify(accInput.id ? 'Cuenta actualizada' : 'Cuenta creada');
    },
    [mutateData, notify]
  );

  const deleteAccount = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      notify('Cuenta eliminada', 'info');
    },
    [mutateData, notify]
  );

  const reconcileAccount = useCallback(
    (id: string, exactBalance: number) => {
      mutateData((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === id ? { ...a, balance: roundMoney(exactBalance) } : a
        ),
      }));
      notify('Saldo cuadrado exactamente');
    },
    [mutateData, notify]
  );

  const saveBill = useCallback(
    (billInput: Omit<Bill, 'id' | 'paidHistory'> & { id?: string; paidHistory?: Bill['paidHistory'] }) => {
      const wasExisting = Boolean(billInput.id && dataRef.current.bills.some((b) => b.id === billInput.id));
      mutateData((prev) => {
        const exists = Boolean(billInput.id && prev.bills.some((b) => b.id === billInput.id));
        if (exists && billInput.id) {
          return {
            ...prev,
            bills: prev.bills.map((b) =>
              b.id === billInput.id
                ? { ...b, ...billInput, id: billInput.id, paidHistory: billInput.paidHistory ?? b.paidHistory }
                : b
            ),
          };
        }
        const created: Bill = {
          ...billInput,
          id: billInput.id || generateId('bill'),
          paidHistory: billInput.paidHistory || [],
        };
        return { ...prev, bills: [...prev.bills, created] };
      });
      notify(wasExisting ? 'Gasto fijo actualizado' : 'Gasto fijo / suscripción guardado');
    },
    [mutateData, notify]
  );

  const deleteBill = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        bills: prev.bills.filter((b) => b.id !== id),
      }));
      notify('Pago eliminado', 'info');
    },
    [mutateData, notify]
  );

  const payBill = useCallback(
    (billId: string, paidAmount: number, accountId: string, date = getTodayISO()) => {
      mutateData((prev) => {
        const bill = prev.bills.find((b) => b.id === billId);
        if (!bill) return prev;
        const account = prev.accounts.find((a) => a.id === accountId);
        const tx: Transaction = {
          id: generateId('tx'),
          type: 'expense',
          amount: amountInAccount(paidAmount, bill.currency, account, prev.settings),
          currency: account?.currency || bill.currency,
          categoryId: bill.categoryId,
          accountId,
          description: `Pago: ${bill.name}`,
          date,
          billId: bill.id,
          notes: bill.notes,
          createdAt: new Date().toISOString(),
        };

        const nextAccounts = applyTransactionToAccounts(prev.accounts, tx, 1);
        const nextBills = prev.bills.map((b) =>
          b.id === billId ? advanceBill(b, { date, amount: roundMoney(paidAmount), transactionId: tx.id }) : b
        );

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: [tx, ...prev.transactions],
          bills: nextBills,
        };
      });
      notify('Pago registrado y descontado de tu cuenta');
    },
    [mutateData, notify]
  );

  const unmarkBillPaid = useCallback(
    (billId: string) => {
      mutateData((prev) => ({
        ...prev,
        bills: prev.bills.map((b) => (b.id === billId ? { ...b, status: 'pending' } : b)),
      }));
      notify('Marcado como pendiente nuevamente', 'info');
    },
    [mutateData, notify]
  );

  const saveIncomeSource = useCallback(
    (srcInput: Omit<IncomeSource, 'id'> & { id?: string }) => {
      mutateData((prev) => {
        if (srcInput.id) {
          return {
            ...prev,
            incomeSources: prev.incomeSources.map((s) =>
              s.id === srcInput.id ? { ...s, ...srcInput, id: srcInput.id } : s
            ),
          };
        }
        return {
          ...prev,
          incomeSources: [...prev.incomeSources, { ...srcInput, id: generateId('inc') }],
        };
      });
      notify(srcInput.id ? 'Fuente de ingreso actualizada' : 'Fuente de ingreso agregada');
    },
    [mutateData, notify]
  );

  const deleteIncomeSource = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        incomeSources: prev.incomeSources.filter((s) => s.id !== id),
      }));
      notify('Fuente de ingreso eliminada', 'info');
    },
    [mutateData, notify]
  );

  const receiveIncomeSource = useCallback(
    (sourceId: string, actualAmount?: number, accountId?: string, date = getTodayISO()) => {
      mutateData((prev) => {
        const src = prev.incomeSources.find((s) => s.id === sourceId);
        if (!src) return prev;
        const targetAccId = accountId || src.accountId;
        const acc = prev.accounts.find((a) => a.id === targetAccId);
        const amount = amountInAccount(actualAmount ?? src.amount, src.currency, acc, prev.settings);

        const tx: Transaction = {
          id: generateId('tx'),
          type: 'income',
          amount,
          currency: acc?.currency || src.currency,
          categoryId: src.categoryId,
          accountId: targetAccId,
          description: src.name,
          date,
          incomeSourceId: src.id,
          notes: src.notes,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          accounts: applyTransactionToAccounts(prev.accounts, tx, 1),
          transactions: [tx, ...prev.transactions],
          incomeSources: prev.incomeSources.map((s) =>
            s.id === sourceId ? { ...s, lastReceivedDate: date } : s
          ),
        };
      });
      notify('¡Ingreso cobrado y sumado a tu cuenta!');
    },
    [mutateData, notify]
  );

  const saveBudget = useCallback(
    (budInput: Omit<Budget, 'id'> & { id?: string }) => {
      mutateData((prev) => {
        const existingByCat = prev.budgets.find(
          (b) => b.categoryId === budInput.categoryId && b.id !== budInput.id
        );
        if (budInput.id) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === budInput.id ? { ...b, ...budInput, id: budInput.id } : b
            ),
          };
        }
        if (existingByCat) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === existingByCat.id ? { ...b, limit: budInput.limit, currency: budInput.currency } : b
            ),
          };
        }
        return {
          ...prev,
          budgets: [...prev.budgets, { ...budInput, id: generateId('bud') }],
        };
      });
      notify('Presupuesto guardado');
    },
    [mutateData, notify]
  );

  const deleteBudget = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== id),
      }));
      notify('Presupuesto eliminado', 'info');
    },
    [mutateData, notify]
  );

  const saveDebt = useCallback(
    (debtInput: Omit<Debt, 'id' | 'payments'> & { id?: string; payments?: Debt['payments'] }) => {
      mutateData((prev) => {
        if (debtInput.id) {
          return {
            ...prev,
            debts: prev.debts.map((d) =>
              d.id === debtInput.id
                ? { ...d, ...debtInput, id: debtInput.id, payments: debtInput.payments ?? d.payments }
                : d
            ),
          };
        }
        return {
          ...prev,
          debts: [
            ...prev.debts,
            { ...debtInput, id: generateId('debt'), payments: debtInput.payments || [] },
          ],
        };
      });
      notify(debtInput.id ? 'Registro actualizado' : 'Deuda / préstamo registrado');
    },
    [mutateData, notify]
  );

  const deleteDebt = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        debts: prev.debts.filter((d) => d.id !== id),
      }));
      notify('Registro eliminado', 'info');
    },
    [mutateData, notify]
  );

  const recordDebtPayment = useCallback(
    (debtId: string, amount: number, accountId: string, date: string, note?: string, createTx = true) => {
      mutateData((prev) => {
        const debt = prev.debts.find((d) => d.id === debtId);
        if (!debt) return prev;

        let nextAccounts = prev.accounts;
        let nextTxs = prev.transactions;
        let txId: string | undefined;

        if (createTx && accountId) {
          const acc = prev.accounts.find((a) => a.id === accountId);
          const isOwe = debt.direction === 'i_owe';
          const tx: Transaction = {
            id: generateId('tx'),
            type: isOwe ? 'expense' : 'income',
            amount: amountInAccount(amount, debt.currency, acc, prev.settings),
            currency: acc?.currency || debt.currency,
            categoryId: isOwe ? 'cat_debt' : 'cat_refund',
            accountId,
            description: isOwe
              ? `Abono deuda: ${debt.name} (${debt.personOrEntity})`
              : `Cobro préstamo: ${debt.name} (${debt.personOrEntity})`,
            date,
            debtId: debt.id,
            notes: note,
            createdAt: new Date().toISOString(),
          };
          txId = tx.id;
          nextAccounts = applyTransactionToAccounts(prev.accounts, tx, 1);
          nextTxs = [tx, ...prev.transactions];
        }

        const nextDebts = prev.debts.map((d) => {
          if (d.id !== debtId) return d;
          const payment = {
            id: generateId('dp'),
            date,
            amount: roundMoney(amount),
            accountId,
            transactionId: txId,
            note,
          };
          return {
            ...d,
            paidAmount: roundMoney(Math.min(d.totalAmount, d.paidAmount + amount)),
            payments: [payment, ...d.payments],
          };
        });

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: nextTxs,
          debts: nextDebts,
        };
      });
      notify('Movimiento de deuda registrado');
    },
    [mutateData, notify]
  );

  const saveGoal = useCallback(
    (goalInput: Omit<SavingsGoal, 'id'> & { id?: string }) => {
      mutateData((prev) => {
        if (goalInput.id) {
          return {
            ...prev,
            goals: prev.goals.map((g) =>
              g.id === goalInput.id ? { ...g, ...goalInput, id: goalInput.id } : g
            ),
          };
        }
        return {
          ...prev,
          goals: [...prev.goals, { ...goalInput, id: generateId('goal') }],
        };
      });
      notify(goalInput.id ? 'Meta actualizada' : 'Meta de ahorro creada');
    },
    [mutateData, notify]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      notify('Meta eliminada', 'info');
    },
    [mutateData, notify]
  );

  const contributeToGoal = useCallback(
    (goalId: string, amount: number, accountId?: string, date = getTodayISO()) => {
      mutateData((prev) => {
        const goal = prev.goals.find((g) => g.id === goalId);
        if (!goal) return prev;

        let nextAccounts = prev.accounts;
        let nextTxs = prev.transactions;

        if (accountId) {
          const acc = prev.accounts.find((a) => a.id === accountId);
          const isTransferToLinked =
            goal.linkedAccountId && goal.linkedAccountId !== accountId;

          const tx: Transaction = isTransferToLinked
            ? {
                id: generateId('tx'),
                type: 'transfer',
                amount: amountInAccount(amount, goal.currency, acc, prev.settings),
                currency: acc?.currency || goal.currency,
                categoryId: '',
                accountId,
                toAccountId: goal.linkedAccountId,
                toAmount: amountInAccount(
                  amount,
                  goal.currency,
                  prev.accounts.find((a) => a.id === goal.linkedAccountId),
                  prev.settings
                ),
                description: `Aporte a meta: ${goal.name}`,
                date,
                goalId: goal.id,
                createdAt: new Date().toISOString(),
              }
            : {
                id: generateId('tx'),
                type: 'expense',
                amount: amountInAccount(amount, goal.currency, acc, prev.settings),
                currency: acc?.currency || goal.currency,
                categoryId: 'cat_savings_exp',
                accountId,
                description: `Ahorro meta: ${goal.name}`,
                date,
                goalId: goal.id,
                createdAt: new Date().toISOString(),
              };

          nextAccounts = applyTransactionToAccounts(prev.accounts, tx, 1);
          nextTxs = [tx, ...prev.transactions];
        }

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: nextTxs,
          goals: prev.goals.map((g) =>
            g.id === goalId
              ? { ...g, currentAmount: roundMoney(g.currentAmount + amount) }
              : g
          ),
        };
      });
      notify('¡Aporte sumado a tu meta de ahorro!');
    },
    [mutateData, notify]
  );

  const saveDoc = useCallback(
    (input: Omit<Doc, 'id'> & { id?: string }) => {
      const doc: Doc = { ...input, id: input.id || generateId('doc') };
      mutateData((prev) => {
        const list = prev.documents || [];
        return { ...prev, documents: list.some((d) => d.id === doc.id) ? list.map((d) => (d.id === doc.id ? doc : d)) : [...list, doc] };
      });
      notify('Guardado. Te avisaremos antes de que venza');
    },
    [mutateData, notify]
  );

  const deleteDoc = useCallback(
    (id: string) => {
      mutateData((prev) => ({ ...prev, documents: (prev.documents || []).filter((d) => d.id !== id) }));
      notify('Eliminado', 'info');
    },
    [mutateData, notify]
  );

  const saveCategory = useCallback(
    (catInput: Omit<Category, 'id'> & { id?: string }) => {
      mutateData((prev) => {
        if (catInput.id) {
          return {
            ...prev,
            categories: prev.categories.map((c) =>
              c.id === catInput.id ? { ...c, ...catInput, id: catInput.id } : c
            ),
          };
        }
        return {
          ...prev,
          categories: [...prev.categories, { ...catInput, id: generateId('cat') }],
        };
      });
      notify(catInput.id ? 'Categoría actualizada' : 'Categoría creada');
    },
    [mutateData, notify]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, hidden: true } : c)),
      }));
      notify('Categoría borrada. Lo ya anotado no cambia', 'info');
    },
    [mutateData, notify]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      mutateData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          ratesPerUsd: {
            ...prev.settings.ratesPerUsd,
            ...(patch.ratesPerUsd || {}),
          },
        },
      }));
    },
    [mutateData]
  );

  const loadDemoDataset = useCallback(() => {
    const demo = createDemoData();
    mutateData(() => demo);
    notify('Datos demo cargados y sincronizados en todos tus dispositivos');
  }, [mutateData, notify]);

  const resetAllData = useCallback(() => {
    const clean = createInitialData();
    clean.settings.dismissedWelcome = true;
    mutateData(() => clean);
    notify('Todos los datos reiniciados a cero y sincronizados', 'info');
  }, [mutateData, notify]);

  const importFullData = useCallback(
    (incoming: FinanceData) => {
      mutateData(() => hydrateData(incoming));
      notify('Respaldo importado y sincronizado en la nube');
    },
    [mutateData, notify]
  );

  const accounts = useMemo(() => accountsInUse(data), [data]);

  return (
    <FinanceContext.Provider
      value={{
        data,
        accounts,
        roomId,
        syncStatus,
        lastSyncedAt,
        syncError,
        toast,
        notify,
        ready: hadLocalRef.current || lastSyncedAt !== null,
        quickPending,
        quickAdd,
        quickUndo,
        addTransaction,
        updateTransaction,
        repeatIncome,
        deleteTransaction,
        saveAccount,
        deleteAccount,
        reconcileAccount,
        saveBill,
        deleteBill,
        payBill,
        unmarkBillPaid,
        saveIncomeSource,
        deleteIncomeSource,
        receiveIncomeSource,
        saveBudget,
        deleteBudget,
        saveDebt,
        deleteDebt,
        recordDebtPayment,
        saveGoal,
        deleteGoal,
        contributeToGoal,
        saveDoc,
        deleteDoc,
        saveCategory,
        deleteCategory,
        updateSettings,
        raybParts,
        raybFailed,
        addRayb,
        raybToUsd,
        loadDemoDataset,
        resetAllData,
        importFullData,
        syncNow,
        changeRoomId,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
