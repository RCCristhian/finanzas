import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  Account,
  AppSettings,
  Bill,
  Budget,
  Category,
  CloudSyncConfig,
  Debt,
  FinanceData,
  IncomeSource,
  SavingsGoal,
  SyncStatus,
  Transaction,
} from '../types';
import { createDemoData, createInitialData } from '../data/defaults';
import {
  addPeriodToDate,
  generateId,
  getTodayISO,
  roundMoney,
} from '../utils/format';
import {
  findOrCreatePrivateGist,
  loadSyncConfig,
  parseMagicSyncFromHash,
  pullFromGist,
  pushToGist,
  saveSyncConfig,
  verifyGithubToken,
} from '../services/gistSync';

const STORAGE_KEY = 'cf_finance_data_v1';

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

function loadLocalData(): FinanceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialData();
    const parsed = JSON.parse(raw) as Partial<FinanceData>;
    const base = createInitialData();
    return {
      ...base,
      ...parsed,
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
        ratesPerUsd: {
          ...base.settings.ratesPerUsd,
          ...(parsed.settings?.ratesPerUsd || {}),
        },
      },
      accounts: parsed.accounts || base.accounts,
      categories: parsed.categories?.length ? parsed.categories : base.categories,
      transactions: parsed.transactions || [],
      bills: parsed.bills || [],
      incomeSources: parsed.incomeSources || [],
      budgets: parsed.budgets || [],
      debts: parsed.debts || [],
      goals: parsed.goals || [],
    };
  } catch {
    return createInitialData();
  }
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface FinanceContextValue {
  data: FinanceData;
  syncConfig: CloudSyncConfig | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  toast: ToastMessage | null;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;

  // Transactions
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  updateTransaction: (tx: Transaction) => void;
  deleteTransaction: (id: string) => void;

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

  // Categories
  saveCategory: (cat: Omit<Category, 'id'> & { id?: string }) => void;
  deleteCategory: (id: string) => void;

  // Settings & Data management
  updateSettings: (patch: Partial<AppSettings>) => void;
  loadDemoDataset: () => void;
  resetAllData: () => void;
  importFullData: (incoming: FinanceData) => void;

  // Cloud Sync
  connectCloudSync: (token: string, existingGistId?: string) => Promise<{ created: boolean; pulledRemote: boolean }>;
  disconnectCloudSync: () => void;
  syncNow: (direction?: 'auto' | 'push' | 'pull') => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<FinanceData>(() => loadLocalData());
  const [syncConfig, setSyncConfig] = useState<CloudSyncConfig | null>(() => loadSyncConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const syncConfigRef = useRef(syncConfig);
  syncConfigRef.current = syncConfig;
  const pushTimerRef = useRef<number | null>(null);
  const skipNextPushRef = useRef(false);
  const lastVisibilityPullRef = useRef<number>(Date.now());

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  // Apply dark/light theme class
  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [data.settings.theme]);

  // Persist locally & schedule cloud push
  const mutateData = useCallback((updater: (prev: FinanceData) => FinanceData) => {
    setData((prev) => {
      const next: FinanceData = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage quota warning
      }
      return next;
    });
  }, []);

  // Sync helper
  const syncNow = useCallback(
    async (direction: 'auto' | 'push' | 'pull' = 'auto') => {
      const cfg = syncConfigRef.current;
      if (!cfg?.token || !cfg?.gistId) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      setSyncError(null);

      try {
        if (direction === 'push') {
          const syncedAt = await pushToGist(cfg, dataRef.current);
          const updatedCfg = { ...cfg, lastSyncedAt: syncedAt };
          setSyncConfig(updatedCfg);
          saveSyncConfig(updatedCfg);
          setSyncStatus('synced');
          return;
        }

        const remote = await pullFromGist(cfg);
        const localTime = new Date(dataRef.current.updatedAt || 0).getTime();
        const remoteTime = remote ? new Date(remote.updatedAt || 0).getTime() : 0;

        if (direction === 'pull' || (remote && remoteTime > localTime + 500)) {
          if (remote) {
            skipNextPushRef.current = true;
            setData(remote);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
          }
          const updatedCfg = { ...cfg, lastSyncedAt: new Date().toISOString() };
          setSyncConfig(updatedCfg);
          saveSyncConfig(updatedCfg);
          setSyncStatus('synced');
          if (direction === 'pull') notify('Datos actualizados desde la nube');
        } else {
          const syncedAt = await pushToGist(cfg, dataRef.current);
          const updatedCfg = { ...cfg, lastSyncedAt: syncedAt };
          setSyncConfig(updatedCfg);
          saveSyncConfig(updatedCfg);
          setSyncStatus('synced');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error de sincronización';
        setSyncError(message);
        setSyncStatus('error');
      }
    },
    [notify]
  );

  // Auto-push debounced when data.updatedAt changes
  const isFirstRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    const cfg = syncConfigRef.current;
    if (!cfg?.token || !cfg?.gistId || !cfg.autoSync) return;

    if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    pushTimerRef.current = window.setTimeout(() => {
      syncNow('push');
    }, 1500);

    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [data.updatedAt, syncNow]);

  // Handle Magic Pairing Link (#sync=...) on mount, or initial cloud pull
  useEffect(() => {
    const magic = parseMagicSyncFromHash();
    if (magic) {
      (async () => {
        setSyncStatus('syncing');
        try {
          const { login } = await verifyGithubToken(magic.token);
          const newCfg: CloudSyncConfig = {
            token: magic.token,
            gistId: magic.gistId,
            autoSync: true,
            githubUser: login,
          };
          saveSyncConfig(newCfg);
          setSyncConfig(newCfg);
          syncConfigRef.current = newCfg;

          const remote = await pullFromGist(newCfg);
          if (remote) {
            skipNextPushRef.current = true;
            setData(remote);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
          }
          const finalCfg = { ...newCfg, lastSyncedAt: new Date().toISOString() };
          saveSyncConfig(finalCfg);
          setSyncConfig(finalCfg);
          setSyncStatus('synced');
          notify(`¡Dispositivo vinculado a @${login}! Datos sincronizados.`, 'success');
        } catch (err) {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'No se pudo vincular el enlace');
          notify('No se pudo vincular con el enlace QR', 'error');
        }
      })();
      return;
    }

    if (syncConfigRef.current?.token && syncConfigRef.current?.gistId) {
      syncNow('auto');
    }

    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        syncConfigRef.current?.token &&
        syncConfigRef.current?.gistId &&
        Date.now() - lastVisibilityPullRef.current > 20000
      ) {
        lastVisibilityPullRef.current = Date.now();
        syncNow('auto');
      }
    };
    const onOnline = () => {
      if (syncConfigRef.current?.token && syncConfigRef.current?.gistId) {
        syncNow('auto');
      } else {
        setSyncStatus('idle');
      }
    };
    const onOffline = () => setSyncStatus('offline');

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [notify, syncNow]);

  const connectCloudSync = useCallback(
    async (token: string, existingGistId?: string) => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const res = await findOrCreatePrivateGist(token, dataRef.current, existingGistId);
        const newCfg: CloudSyncConfig = {
          token: token.trim(),
          gistId: res.gistId,
          autoSync: true,
          githubUser: res.login,
          lastSyncedAt: new Date().toISOString(),
        };
        saveSyncConfig(newCfg);
        setSyncConfig(newCfg);
        syncConfigRef.current = newCfg;

        let pulledRemote = false;
        if (res.remoteData) {
          // If local has 0 transactions and remote has data, or remote is newer, pull remote!
          const localHasData = dataRef.current.transactions.length > 0 || dataRef.current.bills.length > 0;
          const remoteTime = new Date(res.remoteData.updatedAt || 0).getTime();
          const localTime = new Date(dataRef.current.updatedAt || 0).getTime();
          if (!localHasData || remoteTime > localTime) {
            skipNextPushRef.current = true;
            setData(res.remoteData);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(res.remoteData));
            pulledRemote = true;
          } else {
            await pushToGist(newCfg, dataRef.current);
          }
        }
        setSyncStatus('synced');
        notify(
          res.created
            ? `Bóveda privada creada en GitHub (@${res.login})`
            : pulledRemote
              ? `Conectado a @${res.login} y datos descargados`
              : `Conectado y sincronizado con @${res.login}`
        );
        return { created: res.created, pulledRemote };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al conectar con GitHub';
        setSyncError(msg);
        setSyncStatus('error');
        throw err;
      }
    },
    [notify]
  );

  const disconnectCloudSync = useCallback(() => {
    saveSyncConfig(null);
    setSyncConfig(null);
    syncConfigRef.current = null;
    setSyncStatus('idle');
    setSyncError(null);
    notify('Sincronización desconectada (tus datos siguen guardados localmente)', 'info');
  }, [notify]);

  // --- CRUD Actions ---
  const addTransaction = useCallback(
    (txInput: Omit<Transaction, 'id' | 'createdAt'>): Transaction => {
      const tx: Transaction = {
        ...txInput,
        id: generateId('tx'),
        createdAt: new Date().toISOString(),
      };
      mutateData((prev) => ({
        ...prev,
        accounts: applyTransactionToAccounts(prev.accounts, tx, 1),
        transactions: [tx, ...prev.transactions],
      }));
      return tx;
    },
    [mutateData]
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
      notify('Movimiento actualizado');
    },
    [mutateData, notify]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      mutateData((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        const accounts = existing
          ? applyTransactionToAccounts(prev.accounts, existing, -1)
          : prev.accounts;
        return {
          ...prev,
          accounts,
          transactions: prev.transactions.filter((t) => t.id !== id),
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
      mutateData((prev) => {
        if (billInput.id) {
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
          id: generateId('bill'),
          paidHistory: billInput.paidHistory || [],
        };
        return { ...prev, bills: [...prev.bills, created] };
      });
      notify(billInput.id ? 'Pago programado actualizado' : 'Cuenta por pagar agregada');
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
          amount: roundMoney(paidAmount),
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
        const nextBills = prev.bills.map((b) => {
          if (b.id !== billId) return b;
          const history = [
            { date, amount: roundMoney(paidAmount), transactionId: tx.id },
            ...b.paidHistory,
          ];
          if (b.frequency === 'once') {
            return { ...b, status: 'paid' as const, paidHistory: history };
          }
          // Recurring: advance to next due date automatically!
          return {
            ...b,
            status: 'pending' as const,
            dueDate: addPeriodToDate(b.dueDate, b.frequency),
            paidHistory: history,
          };
        });

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: [tx, ...prev.transactions],
          bills: nextBills,
        };
      });
      notify('Pago registrado y saldo descontado');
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
        const amount = roundMoney(actualAmount ?? src.amount);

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
            amount: roundMoney(amount),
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
                amount: roundMoney(amount),
                currency: acc?.currency || goal.currency,
                categoryId: '',
                accountId,
                toAccountId: goal.linkedAccountId,
                description: `Aporte a meta: ${goal.name}`,
                date,
                goalId: goal.id,
                createdAt: new Date().toISOString(),
              }
            : {
                id: generateId('tx'),
                type: 'expense',
                amount: roundMoney(amount),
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
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      notify('Categoría eliminada', 'info');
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
    notify('Datos de ejemplo cargados para explorar la app');
  }, [mutateData, notify]);

  const resetAllData = useCallback(() => {
    const clean = createInitialData();
    clean.settings.dismissedWelcome = true;
    mutateData(() => clean);
    notify('Todos los datos fueron reiniciados a cero', 'info');
  }, [mutateData, notify]);

  const importFullData = useCallback(
    (incoming: FinanceData) => {
      mutateData(() => incoming);
      notify('Respaldo importado correctamente');
    },
    [mutateData, notify]
  );

  return (
    <FinanceContext.Provider
      value={{
        data,
        syncConfig,
        syncStatus,
        syncError,
        toast,
        notify,
        addTransaction,
        updateTransaction,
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
        saveCategory,
        deleteCategory,
        updateSettings,
        loadDemoDataset,
        resetAllData,
        importFullData,
        connectCloudSync,
        disconnectCloudSync,
        syncNow,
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
