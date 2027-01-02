export type Currency = 'PEN' | 'USD' | 'COP' | 'MXN' | 'EUR';

export type AccountType =
  | 'cash'
  | 'bank'
  | 'wallet'
  | 'credit_card'
  | 'savings'
  | 'investment';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  /** For credit_card, balance represents current debt owed (>= 0). For all other accounts, available funds. */
  balance: number;
  creditLimit?: number;
  closingDay?: number;
  dueDay?: number;
  color: string;
  icon: string;
  includeInNetWorth: boolean;
  notes?: string;
}

export type CategoryType = 'expense' | 'income';
export type BudgetBucket = 'needs' | 'wants' | 'savings';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  bucket?: BudgetBucket;
  /** Borrada: no se ofrece, pero lo ya anotado conserva su nombre */
  hidden?: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: Currency;
  /** Used when transferring between accounts with different currencies */
  toAmount?: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  description: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  tags?: string[];
  billId?: string;
  incomeSourceId?: string;
  debtId?: string;
  goalId?: string;
  /** Cambio de moneda: el ingreso del que salieron estos dólares */
  exchangeOf?: string;
  createdAt: string;
}

export type BillFrequency =
  | 'once'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'bimonthly'
  | 'yearly';

export interface BillPaymentRecord {
  date: string;
  amount: number;
  transactionId?: string;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  currency: Currency;
  categoryId: string;
  accountId: string;
  dueDate: string; // YYYY-MM-DD
  frequency: BillFrequency;
  status: 'pending' | 'paid';
  /** Se paga solo en cada fecha desde esta. Vacío: a mano. Sin el dato: solas las suscripciones. */
  autoFrom?: string;
  /** Optional: total installments for a purchase in cuotas (e.g. MercadoLibre 6 cuotas) */
  totalInstallments?: number;
  /** Optional: remaining installments left to pay (auto-decrements on each payment) */
  remainingInstallments?: number;
  notes?: string;
  paidHistory: BillPaymentRecord[];
}

export type IncomeFrequency = 'monthly' | 'biweekly' | 'weekly' | 'yearly' | 'irregular';

export interface IncomeSource {
  id: string;
  name: string;
  amount: number;
  currency: Currency;
  categoryId: string;
  accountId: string;
  frequency: IncomeFrequency;
  payDays: number[]; // e.g., [15, 30] or [28]
  active: boolean;
  notes?: string;
  lastReceivedDate?: string;
  /** Se agrega solo cada día de pago posterior a esta fecha. Sin fecha: se cobra a mano. */
  autoFrom?: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  limit: number;
  currency: Currency;
}

export type DebtDirection = 'i_owe' | 'owed_to_me';

export interface DebtPayment {
  id: string;
  date: string;
  amount: number;
  accountId: string;
  transactionId?: string;
  note?: string;
}

export interface Debt {
  id: string;
  direction: DebtDirection;
  name: string;
  personOrEntity: string;
  totalAmount: number;
  paidAmount: number;
  currency: Currency;
  monthlyInstallment?: number;
  interestRate?: number;
  dueDate?: string;
  notes?: string;
  payments: DebtPayment[];
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  deadline?: string;
  color: string;
  icon: string;
  linkedAccountId?: string;
  notes?: string;
}

export type DocKind = 'warranty' | 'id' | 'insurance' | 'domain' | 'license' | 'other';

/** Algo que vence: una garantía, un documento, un seguro, un dominio o una licencia. */
export interface Doc {
  id: string;
  kind: DocKind;
  name: string;
  expires: string; // YYYY-MM-DD
  /** Cuántos días antes avisar. */
  remindDays: number;
  /** Garantías: fecha de compra y cuántos meses dura (0: se puso la fecha a mano). */
  bought?: string;
  months?: number;
  notes?: string;
}

export interface AppSettings {
  primaryCurrency: Currency;
  /** Exchange rate relative to 1 USD (e.g., PEN: 3.75 means 1 USD = 3.75 PEN) */
  ratesPerUsd: Record<Currency, number>;
  theme: 'dark' | 'light';
  privacyMode: boolean;
  pinCode: string | null;
  userName: string;
  dismissedWelcome?: boolean;
  /** Los sueldos anotados antes de 2027 ya se pasaron a cobro automático */
  salariesAuto?: boolean;
  /** Gasto suelto de un mes, escrito a mano para el pronóstico */
  dailyEstimate?: number;
  /** Categorías de gasto que salen primero, en orden */
  quickCats?: string[];
  /** Retiros de Ray-B que el dueño no quiere pasar a sus finanzas */
  raybSkip?: string[];
}

export interface FinanceData {
  version: number;
  updatedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  bills: Bill[];
  incomeSources: IncomeSource[];
  budgets: Budget[];
  debts: Debt[];
  goals: SavingsGoal[];
  documents?: Doc[];
  settings: AppSettings;
}

export interface CloudSyncConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  githubUser?: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export type NavTab =
  | 'dashboard'
  | 'transactions'
  | 'bills'
  | 'incomes'
  | 'accounts'
  | 'budgets'
  | 'debts'
  | 'goals'
  | 'docs'
  | 'reports'
  | 'settings';
