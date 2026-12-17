export type TransactionType = 'expense' | 'income' | 'transfer';
export type CategoryType = 'expense' | 'income';
export type BudgetPeriod = 'monthly' | 'yearly';
export type MemberRole = 'super_admin' | 'owner' | 'admin' | 'user' | 'member' | 'viewer';

export const SUPER_USER_EMAILS = [
  'michael.liarzi@gmail.com',
  'michaelliarzi@gmail.com',
  'liarzim@gmail.com',
  'michael@liarzi.com',
];

export const isSuperUserEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return (
    SUPER_USER_EMAILS.some((e) => e.toLowerCase() === lower) ||
    lower.includes('liarzi') ||
    lower.startsWith('michael.liarzi') ||
    lower === 'admin@homebudget.local'
  );
};

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  view_preferences?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Household {
  id: string;
  name: string;
  currency: string;
  icon?: string;
  color?: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  role?: MemberRole;
  members_count?: number;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string;
  role: MemberRole;
  is_default: boolean;
  joined_at: string;
  profile?: Profile;
  email?: string;
  full_name?: string;
}

export interface HouseholdInvitation {
  id: string;
  household_id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  token: string;
  token_type: 'invite' | 'password_reset';
  invited_by?: string;
  created_at: string;
  expires_at: string;
  used_at?: string | null;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
}

export interface MacroCategory {
  id: string;
  household_id: string;
  name: string;
  type: 'expense' | 'income';
  color: string;
  icon: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  household_id: string;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  parent_id?: string | null;
  macro_category_id?: string | null;
  is_system?: boolean;
  created_at: string;
  updated_at: string;
  macro_category?: MacroCategory;
}

export interface BusinessMapping {
  id: string;
  household_id: string;
  pattern: string;
  category_id: string;
  priority: number;
  is_regex: boolean;
  created_at: string;
  updated_at: string;
  category?: Category;
}

export interface CardMapping {
  id: string;
  household_id: string;
  raw_pattern: string; // Raw credit card name or bank provider pattern from statement e.g. "כרטיס ויזה כאל 1234"
  display_name: string; // Friendly display source name e.g. "ויזה כאל זהב (אישי)"
  card_last_digits?: string | null;
  payment_type?: 'credit_card' | 'bank_transfer' | 'cash' | 'direct_debit' | 'other';
  color?: string;
  created_at: string;
  updated_at: string;
}

export interface BankAccount {
  id: string;
  household_id: string;
  provider_name: string;
  account_number_masked: string;
  account_type: 'checking' | 'credit_card' | 'savings' | 'investment';
  currency: string;
  current_balance: number;
  sync_status: 'active' | 'syncing' | 'error' | 'disconnected';
  last_synced_at: string | null;
  auth_token_ref?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  household_id: string;
  date: string; // YYYY-MM-DD - Transaction Date (תאריך עסקה)
  billing_date?: string | null; // YYYY-MM-DD - Billing Date (תאריך חיוב / הצגה)
  amount: number; // Billing Amount in household currency (סכום חיוב)
  original_amount?: number | null; // Original Transaction Amount (סכום מקורי)
  original_currency?: string | null; // Original Currency (מטבע מקור)
  category_id: string | null;
  transaction_type: TransactionType;
  payee_name: string;
  original_description?: string | null;
  payment_method?: string; // Card Name or Payment Type
  card_last_digits?: string | null;
  is_hidden: boolean; // Soft delete / filter flag
  source_reference_id?: string | null; // Deduplication ref for Open Banking webhooks
  reference_number?: string | null; // Voucher / Reference number (מספר שובר / אסמכתא)
  statement_category?: string | null; // Industry / classification from statement (ענף)
  bank_account_id?: string | null;
  notes?: string | null; // Remarks / Notes (הערות)
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  category?: Category;
}

export interface Budget {
  id: string;
  household_id: string;
  category_id: string;
  period_type: BudgetPeriod;
  year: number;
  month?: number | null; // 1-12 for monthly, null for yearly
  limit_amount: number;
  created_at: string;
  updated_at: string;
  category?: Category;
  spent_amount?: number; // Computed field
}

export interface Savings {
  id: string;
  household_id: string;
  account_name: string;
  institution?: string | null;
  year: number;
  opening_balance: number;
  closing_balance: number;
  target_amount?: number | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSession {
  user: Profile | null;
  households: Household[];
  activeHousehold: Household | null;
  isAuthenticated: boolean;
  isDemoMode: boolean;
}

// ==========================================
// DATA INGESTION & COLUMN MAPPING TYPES
// ==========================================

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: Record<string, any>[];
  rawGrid: any[][];
  headerRowIndex: number;
  formattedRows?: Record<string, string>[];
  formattedGrid?: string[][];
}

export interface ParsedFile {
  fileName: string;
  fileSize: number;
  fileType: 'xlsx' | 'xls' | 'csv';
  sheets: ParsedSheet[];
  activeSheetName: string;
}

export type AmountMappingMode = 'single' | 'debit_credit';

export interface ColumnMapping {
  // 1. Dates (2 sets)
  dateColumn: string; // Transaction Date (תאריך עסקה)
  billingDateColumn?: string; // Billing Date / Expense Month (תאריך חיוב / הצגה)
  defaultBillingDate?: string; // Manual calendar Billing Date when no column exists (YYYY-MM-DD)
  dateFormat?: string;

  // 2. Payee / Merchant
  payeeColumn: string;

  // 3. Amounts (2 sets)
  amountMode: AmountMappingMode;
  amountColumn: string; // Billing / Actual Amount in household currency (סכום חיוב / בפועל)
  debitColumn?: string;
  creditColumn?: string;
  reverseAmountSign?: boolean;

  originalAmountColumn?: string; // Original Transaction Amount (סכום עסקה מקורי)
  originalCurrencyColumn?: string; // Original Currency column (מטבע מקורי)
  defaultOriginalCurrency?: string; // Fallback currency (e.g. ILS, USD, EUR)

  // 4. Card / Payment Method & Bulk Setting
  paymentMethodColumn?: string; // Card Name / Payment Method column from Excel
  bulkPaymentMethod?: string; // Bulk override card name for all rows in batch
  cardDigitsColumn?: string; // Last 4 digits column

  // 5. Remarks & Metadata
  notesColumn?: string; // Remarks / Notes (הערות / פרטים נוספים)
  categoryColumn?: string; // Statement category / industry (ענף)
  referenceColumn?: string; // Reference / Voucher number (אסמכתא / שובר)
}

export interface TransformedImportRow {
  id: string;
  originalRowIndex: number;
  date: string; // YYYY-MM-DD - Transaction Date
  billing_date?: string | null; // YYYY-MM-DD - Billing Date
  payee_name: string;
  amount: number; // Actual Billing Amount in household currency
  original_amount?: number | null; // Original transaction sum
  original_currency?: string | null; // Original currency (USD, EUR, ILS...)
  transaction_type: TransactionType;
  category_id: string | null;
  auto_matched_rule?: string;
  payment_method: string;
  card_last_digits: string | null;
  notes: string | null;
  reference_number?: string | null;
  statement_category?: string | null;
  is_hidden: boolean; // Soft delete / hide flag in preview
  isValid: boolean;
  validationError?: string;
  selected: boolean;
}

export interface ImportBatchSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  hiddenRowsCount: number;
  totalIncome: number;
  totalExpense: number;
  autoCategorizedCount: number;
}

// ==========================================
// DASHBOARD & DRILL-DOWN VISUALIZATION TYPES
// ==========================================

export interface CategoryDrillDown {
  category: Category;
  actualAmount: number;
  budgetAmount: number;
  transactions: Transaction[];
  percentageOfBudget: number;
}

export interface MacroGroup {
  id: string;
  name: string;
  hebrewName: string;
  type: 'expense' | 'income';
  color?: string;
  icon: string;
  totalAmount: number;
  totalBudget: number;
  categories: CategoryDrillDown[];
}

export interface SavingsDistributionItem {
  type: string;
  label: string;
  amount: number;
  percentage: number;
  color: string;
  monthlyDeposit?: number;
}

export interface SavingsYearlySummary {
  year: number;
  startOfYearBaseline: number;
  currentTotal: number;
  netGrowth: number;
  netGrowthPercentage: number;
  monthlyAverageDeposit: number;
  items: SavingsDistributionItem[];
}

// ==========================================
// MANUAL ENTRY & HISTORICAL INGESTION TYPES
// ==========================================

export interface ManualEntryFormData {
  date: string;
  amount: string;
  transaction_type: 'expense' | 'income' | 'savings';
  category_id: string;
  payee_name: string;
  payment_method: string;
  card_last_digits?: string;
  notes?: string;
  is_hidden?: boolean;
}

export interface HistoricalCategoryMonthlyRow {
  categoryName: string;
  categoryType: 'expense' | 'income';
  monthlyAmounts: Record<number, number>; // month 1-12 -> amount
}

export interface HistoricalYearlySheetData {
  year: number;
  title: string;
  expenseRows: HistoricalCategoryMonthlyRow[];
  incomeRows: HistoricalCategoryMonthlyRow[];
  savingsRows: {
    accountName: string;
    institution: string;
    openingBalance: number;
    closingBalance: number;
  }[];
}

export interface HistoricalImportResult {
  success: boolean;
  year: number;
  transactionsGenerated: number;
  savingsGenerated: number;
  error?: string;
}

// ==========================================
// CAPITAL MARKET & INVESTMENT PORTFOLIO TYPES
// ==========================================

export type SecurityType =
  | 'stock' // מניה
  | 'etf' // קרן סל מחקת מדד
  | 'index' // מדד
  | 'mutual_fund' // קרן נאמנות
  | 'bond' // אג״ח ממשלתי / קונצרני
  | 'ira_provident' // קופת גמל / קרן השתלמות מחקה
  | 'tbill' // מק״מ / פיקדון מובנה
  | 'foreign_security' // נייר ערך זר
  | 'commodity' // סחורות / זהב
  | 'crypto' // מטבע קריפטוגרפי
  | 'other'; // נייר ערך אחר

export type InvestmentTrancheType = 'buy' | 'sell' | 'convert';

export interface InvestmentTranche {
  id: string;
  date: string; // תאריך פעולה (YYYY-MM-DD)
  shares: number; // כמות מניות / יחידות (חיובי בקנייה/המרה, שלילי במכירה)
  price_per_share: number; // מחיר ליחידה
  total_cost?: number; // סכום רכישה או תקבול מכירה כולל
  fee: number; // עמלת מסחר
  notes?: string;
  ignore_agorot_fix?: boolean; // אם סומן כ-true, המשתמש בחר לא לתקן פעימה זו והיא לא תוצג שוב לתיקון
  type?: InvestmentTrancheType; // סוג הפעולה: קנייה, מכירה או המרה
  balance_after?: number; // יתרת מניות רצה בתיק לאחר הפעולה
  realized_pnl?: number; // רווח / הפסד ממומש במכירה
  orig_date?: string; // תאריך רכישה מקורי (במקרה של המרת קרן)
}

export type ManagementPillar = 'meitav' | 'bank_securities' | 'bank_deposits' | 'pension_provident';

export interface InvestmentAsset {
  id: string;
  household_id: string;
  management_pillar?: ManagementPillar; // ברירת מחדל: 'meitav'
  institution?: string; // e.g. 'מיטב טרייד', 'בנק הפועלים', 'הראל', 'אלטשולר שחם'
  ticker: string; // סימול נייר (AAPL, VOO, TEVA...) או מזהה קופה/פקדון
  security_number?: string; // מספר נייר בבורסה (למשל 1159250 או ISIN)
  name: string; // שם הנייר / החברה / הפקדון / הקרן
  currency: 'USD' | 'ILS';
  current_price: number; // שער מניה נוכחי בשוק (או שווי נוכחי)
  asset_type: SecurityType; // סוג נייר
  target_allocation_pct?: number;

  // שדות ייעודיים לעוגן 2 (מניות ומדדים בבנק)
  bank_custody_fee_pct?: number; // דמי משמרת / ניהול פקדון ני"ע (%)

  // שדות ייעודיים לעוגן 3 (פקדונות וחסכונות בבנק)
  original_principal?: number; // סכום הקרן המקורית (₪)
  interest_rate?: number; // % ריבית שנתית (למשל 4.25%)
  interest_type?: 'fixed' | 'prime' | 'cpi_linked'; // סוג הריבית
  maturity_date?: string; // תאריך פירעון סופי
  next_exit_date?: string; // תחנת יציאה קרובה
  deposit_start_date?: string; // תאריך הפקדה

  // שדות ייעודיים לעוגן 4 (פנסיה, השתלמות וגמל - רב-חברתי)
  member_name?: 'מיכאל' | 'אורנה' | 'משותף' | string; // עמית
  investment_track?: string; // מסלול השקעה (S&P 500, מניות, כללי...)
  monthly_deposit?: number; // סך הפקדה חודשית שוטפת (עובד + מעביד)
  management_fee_accumulation?: number; // דמי ניהול מצבירה (%)
  management_fee_deposit?: number; // דמי ניהול מהפקדה (%)
  liquidity_year?: string; // שנת נזילות (למשל '2027' או 'נזיל כעת')
  is_liquid?: boolean; // האם נזיל כעת

  details?: Record<string, any>; // גמישות להרחבות נוספות
  tranches: InvestmentTranche[];
  created_at: string;
  updated_at: string;
}

export interface InvestmentSnapshotItem {
  asset_id: string;
  ticker: string;
  security_number?: string;
  name: string;
  currency: 'USD' | 'ILS';
  shares: number;
  avg_cost_price: number;
  total_cost: number;
  market_price: number; // Closing/current price from external site
  market_value: number;
  profit: number;
  return_pct: number;
  quote_date?: string;
  quote_source?: string;
}

export interface InvestmentPeriodicSnapshot {
  id: string;
  household_id: string;
  period_type: 'month' | 'quarter' | 'year' | 'current' | 'daily';
  period_label: string; // e.g. "מרץ 2026", "רבעון Q1 2026", "שנת 2025", "סגירה יומית 2026-10-13"
  date: string; // ISO date of snapshot
  total_invested: number;
  total_value: number;
  total_profit: number;
  total_return_pct: number;
  assets_count: number;
  notes?: string;
  items?: InvestmentSnapshotItem[]; // Per-asset breakdown
}

export interface SecurityDailyPrice {
  id: string;
  ticker: string;
  security_number?: string;
  price_date: string; // YYYY-MM-DD
  closing_price: number;
  currency: string;
  source?: string;
  created_at?: string;
}

// ==========================================
// SYSTEM BACKUPS & RESTORE TYPES
// ==========================================

export type BackupType = 'scheduled_nightly' | 'manual';

export interface SystemBackupRecord {
  id: string;
  created_at: string;
  date: string;
  type: BackupType;
  household_id: string; // 'all' or household UUID
  household_name: string;
  total_rows: number;
  file_size_kb: number;
  tables_summary: Record<string, number>;
  backup_payload?: any;
  status: 'completed' | 'failed' | 'restoring';
  retention_days: number;
}





