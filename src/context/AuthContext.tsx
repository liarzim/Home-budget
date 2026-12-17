import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase, isSupabaseConfigured, signInWithSocialOAuth, signInWithEmail, signOutUser, OAuthProvider } from '../lib/supabase';
import {
  Profile,
  Household,
  Category,
  BusinessMapping,
  CardMapping,
  MacroCategory,
  Transaction,
  Budget,
  Savings,
  HouseholdMember,
  MemberRole,
  SUPER_USER_EMAILS,
  isSuperUserEmail,
  InvestmentAsset,
  InvestmentTranche,
} from '../lib/types';
import {
  mockProfile,
  mockHouseholds,
  mockHouseholdMembers,
  mockCategories,
  mockMacroCategories,
  mockBusinessMappings,
  mockCardMappings,
  mockTransactions,
  mockBudgets,
  mockSavings,
  mockInvestments,
} from '../lib/mockData';

import { Language, sortTranchesByDateDesc } from '../lib/i18n';

// UUID generator helper ensuring 100% valid UUID format for PostgreSQL UUID columns
export const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

interface AuthContextType {
  user: Profile | null;
  households: Household[];
  activeHousehold: Household | null;
  householdMembers: HouseholdMember[];
  isSuperUser: boolean;
  currentRole: 'super_admin' | 'owner' | 'admin' | 'user' | 'viewer';
  canManageUsers: boolean;
  canEditRecords: boolean;
  canDeleteRecords: boolean;
  canImportFiles: boolean;
  canManageSystemTables: boolean;
  isReadOnly: boolean;
  allSystemHouseholds: Household[];
  macroCategories: MacroCategory[];
  categories: Category[];
  businessMappings: BusinessMapping[];
  cardMappings: CardMapping[];
  transactions: Transaction[];
  budgets: Budget[];
  savings: Savings[];
  investments: InvestmentAsset[];
  addInvestmentAsset: (asset: Omit<InvestmentAsset, 'id' | 'created_at' | 'updated_at'>) => void;
  updateInvestmentAsset: (id: string, updates: Partial<InvestmentAsset>) => void;
  deleteInvestmentAsset: (id: string) => void;
  addInvestmentTranche: (assetId: string, tranche: Omit<InvestmentTranche, 'id'>, newCurrentPrice?: number) => void;
  updateInvestmentTranche: (assetId: string, trancheId: string, updates: Partial<InvestmentTranche>, newCurrentPrice?: number, trancheIndex?: number) => void;
  deleteInvestmentTranche: (assetId: string, trancheId: string, trancheIndex?: number) => void;
  saveInvestments: (newList: InvestmentAsset[]) => void;
  saveYearlyBudgetPlan: (year: number, planBudgets: Budget[]) => Promise<{ success: boolean; error?: string }>;
  saveBudgets: (newBudgets: Budget[]) => Promise<{ success: boolean; error?: string }>;
  isLoading: boolean;
  isDemoMode: boolean;
  isSupabaseReady: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  dir: 'rtl' | 'ltr';
  activeTab:
    | 'dashboard'
    | 'transactions'
    | 'budgets'
    | 'savings'
    | 'investments'
    | 'mappings'
    | 'schema'
    | 'import'
    | 'manual-entry'
    | 'migration'
    | 'bank-accounts'
    | 'system-tables'
    | 'users'
    | 'data-audit'
    | 'backups';
  setActiveTab: (
    tab:
      | 'dashboard'
      | 'transactions'
      | 'budgets'
      | 'savings'
      | 'investments'
      | 'mappings'
      | 'schema'
      | 'import'
      | 'manual-entry'
      | 'migration'
      | 'bank-accounts'
      | 'system-tables'
      | 'users'
      | 'data-audit'
      | 'backups'
  ) => void;
  loginWithOAuth: (provider: OAuthProvider) => Promise<{ success: boolean; error?: string }>;
  loginWithEmail: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  loginDemo: (userName?: string) => void;
  logout: () => Promise<void>;
  switchHousehold: (householdId: string) => void;
  toggleTransactionVisibility: (id: string) => Promise<boolean>;
  addTransaction: (tx: Partial<Transaction>, skipDbInsert?: boolean) => Promise<boolean>;
  updateTransaction: (id: string, updates: Partial<Transaction>) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<boolean>;
  addBatchTransactions: (txs: Transaction[], skipDbInsert?: boolean) => void;
  addHousehold: (name: string, currency?: string, icon?: string, color?: string) => Promise<Household | null>;
  createHouseholdAsSuperUser: (name: string, currency?: string, icon?: string, color?: string) => Promise<Household | null>;
  updateHousehold: (
    householdId: string,
    updates: { name?: string; icon?: string; currency?: string; color?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  fetchHouseholdMembers: (householdId: string) => Promise<HouseholdMember[]>;
  addHouseholdMember: (householdId: string, email: string, role: MemberRole, fullName?: string) => Promise<{ success: boolean; error?: string }>;
  updateMemberRole: (memberId: string, newRole: MemberRole) => Promise<{ success: boolean; error?: string }>;
  removeHouseholdMember: (memberId: string) => Promise<{ success: boolean; error?: string }>;
  addMacroCategory: (name: string, type: 'expense' | 'income', color?: string, icon?: string, displayOrder?: number) => void;
  updateMacroCategory: (id: string, name: string, color?: string, icon?: string, displayOrder?: number) => void;
  reorderMacroCategories: (orderedIds: string[]) => void;
  saveUserViewPreferences: (scopeKey: string, prefs: Record<string, any>) => void;
  deleteMacroCategory: (id: string) => void;
  batchAddMacroCategories: (macros: Partial<MacroCategory>[]) => void;
  addCategory: (name: string, type: 'expense' | 'income', color?: string, icon?: string, macroCategoryId?: string | null, parentId?: string | null) => void;
  updateCategory: (id: string, name: string, color?: string, icon?: string, macroCategoryId?: string | null, parentId?: string | null) => void;
  deleteCategory: (id: string) => void;
  batchAddCategories: (cats: Partial<Category>[]) => void;
  addBusinessMapping: (pattern: string, categoryId: string) => void;
  updateBusinessMapping: (id: string, pattern: string, categoryId: string) => void;
  deleteBusinessMapping: (id: string) => void;
  batchAddBusinessMappings: (mappings: { pattern: string; category_id: string }[]) => void;
  addCardMapping: (rawPattern: string, displayName: string, lastDigits?: string, color?: string) => void;
  updateCardMapping: (id: string, rawPattern: string, displayName: string, lastDigits?: string, color?: string) => void;
  deleteCardMapping: (id: string) => void;
  batchAddCardMappings: (mappings: Partial<CardMapping>[]) => void;
  seedDefaultHouseholdData: (targetHouseholdId?: string) => Promise<void>;
  showHiddenNotice: boolean;
  setShowHiddenNotice: (val: boolean) => void;
  clearDemoData: () => void;
  restoreDemoData: () => void;
  isDemoDataCleared: boolean;
}

const DEFAULT_CARD_MAPPINGS: CardMapping[] = [
  { id: '8015215f-4b55-4d4e-81aa-0872dad64ca0', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'מיכאל 7520', display_name: 'אשראי מיכה', card_last_digits: '7520', payment_type: 'credit_card', color: '#4F46E5', created_at: '', updated_at: '' },
  { id: 'f1be7362-2a50-4998-a46d-99925cff8399', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'אורנה 2 0450', display_name: 'אשראי אורנה', card_last_digits: '0450', payment_type: 'credit_card', color: '#EC4899', created_at: '', updated_at: '' },
  { id: '3ff7c730-ad9c-4f9d-a879-83bdca2575c0', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'ויזה פלטינום', display_name: 'שופרסל (2285)', card_last_digits: '2285', payment_type: 'credit_card', color: '#10B981', created_at: '', updated_at: '' },
  { id: '4ff7c730-ad9c-4f9d-a879-83bdca2575c1', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'שופרסל', display_name: 'שופרסל (2285)', card_last_digits: '2285', payment_type: 'credit_card', color: '#10B981', created_at: '', updated_at: '' },
  { id: 'd90ff4ef-21b3-4527-a636-153caa052bfe', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'מקס איט פי', display_name: 'בהצדעה', card_last_digits: null, payment_type: 'credit_card', color: '#F59E0B', created_at: '', updated_at: '' },
  { id: '2e168ad0-6f2a-4911-9cf6-4743104adf60', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'ישראכרט', display_name: 'טוב', card_last_digits: null, payment_type: 'credit_card', color: '#06B6D4', created_at: '', updated_at: '' },
  { id: 'db83a1c2-7b63-4ba4-a0a2-5465da24faf2', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'ויזה 3669', display_name: 'אשראי אורנה', card_last_digits: '3669', payment_type: 'credit_card', color: '#EC4899', created_at: '', updated_at: '' },
  { id: '4f928356-9f1f-4f01-937e-156ebafaf4a7', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'אורנה 3 3669', display_name: 'אשראי אורנה', card_last_digits: '3669', payment_type: 'credit_card', color: '#EC4899', created_at: '', updated_at: '' },
  { id: '220fa7f2-2c22-4dac-bef9-b5daec5d3483', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'פלטינה מסטרקארד', display_name: 'טוב', card_last_digits: null, payment_type: 'credit_card', color: '#06B6D4', created_at: '', updated_at: '' },
  { id: 'd68a6428-2ee3-4ed8-a352-f92878958d58', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'ויזה 1618', display_name: 'הסתדרות', card_last_digits: '1618', payment_type: 'credit_card', color: '#8B5CF6', created_at: '', updated_at: '' },
  { id: 'a58ee6ee-acdc-4d95-b894-c04d62401600', household_id: 'a65b65b2-1fd7-4711-b531-9ea20137c09e', raw_pattern: 'ויזה 7520', display_name: 'אשראי מיכה', card_last_digits: '7520', payment_type: 'credit_card', color: '#4F46E5', created_at: '', updated_at: '' },
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const userRef = useRef<Profile | null>(null);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [allSystemHouseholds, setAllSystemHouseholds] = useState<Household[]>([]);
  const [activeHousehold, setActiveHousehold] = useState<Household | null>(null);
  const [householdMembers, setHouseholdMembers] = useState<HouseholdMember[]>([]);
  const [macroCategories, setMacroCategories] = useState<MacroCategory[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [businessMappings, setBusinessMappings] = useState<BusinessMapping[]>([]);
  const [cardMappings, setCardMappings] = useState<CardMapping[]>(DEFAULT_CARD_MAPPINGS);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [savings, setSavings] = useState<Savings[]>([]);

  const [isDemoDataCleared, setIsDemoDataCleared] = useState<boolean>(() => {
    const flag = localStorage.getItem('demo_data_cleared');
    if (flag === null) {
      localStorage.setItem('demo_data_cleared', 'true');
      return true;
    }
    return flag === 'true';
  });

  const [investments, setInvestments] = useState<InvestmentAsset[]>(() => {
    try {
      const saved = localStorage.getItem('household_investments_data');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const realAssets = parsed
            .filter(
              (a: any) =>
                a &&
                a.id &&
                !String(a.id).includes('sample') &&
                String(a.id) !== 'inv-voo' &&
                String(a.id) !== 'inv-nvda' &&
                String(a.id) !== 'inv-ta125'
            )
            .map((a: any) => {
              const ticker = String(a.ticker || '').trim();
              const secNum = a.security_number || (/^\d+$/.test(ticker) ? ticker : null);
              return {
                ...a,
                security_number: secNum,
                tranches: sortTranchesByDateDesc(
                  (a.tranches || []).map((t: any, idx: number) => ({
                    ...t,
                    id: t.id ? String(t.id) : `tr-${a.id}-${idx}-${Date.now()}`,
                    date: t.date || new Date().toISOString().split('T')[0],
                  }))
                ),
              };
            });

          if (realAssets.length > 0) {
            localStorage.setItem('household_investments_data', JSON.stringify(realAssets));
            return realAssets;
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
    // Clean default slate
    return [];
  });

  const saveInvestments = async (newList: InvestmentAsset[]) => {
    const sortedList = newList.map((a) => ({
      ...a,
      tranches: a.tranches ? sortTranchesByDateDesc(a.tranches) : [],
    }));
    setInvestments(sortedList);
    try {
      localStorage.setItem('household_investments_data', JSON.stringify(sortedList));
    } catch (e) {
      console.error(e);
    }

    if (isSupabaseConfigured && !isDemoMode && activeHousehold) {
      try {
        const payload = sortedList.map((a) => {
          const ticker = String(a.ticker || '').trim();
          const secNum = a.security_number || (/^\d+$/.test(ticker) ? ticker : null);
          return {
            id: a.id,
            household_id: activeHousehold.id,
            ticker: a.ticker,
            security_number: secNum,
            name: a.name,
            currency: a.currency,
            current_price: a.current_price,
            asset_type: a.asset_type,
            tranches: a.tranches,
            created_at: a.created_at || new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
        });
        await supabase.from('investments').upsert(payload);
      } catch (err) {
        console.warn('Supabase investments upsert warning:', err);
      }
    }
  };

  const saveYearlyBudgetPlan = async (year: number, planBudgets: Budget[]): Promise<{ success: boolean; error?: string }> => {
    setBudgets((prev) => {
      const filtered = prev.filter((b) => b.year !== year);
      return [...filtered, ...planBudgets];
    });

    try {
      localStorage.setItem('demo_budgets', JSON.stringify(planBudgets));
    } catch (e) {
      console.error(e);
    }

    if (isSupabaseConfigured && !isDemoMode && activeHousehold) {
      try {
        await supabase
          .from('budgets')
          .delete()
          .eq('household_id', activeHousehold.id)
          .eq('year', year);

        if (planBudgets.length > 0) {
          const payload = planBudgets.map((b) => ({
            id: b.id || generateUUID(),
            household_id: activeHousehold.id,
            category_id: b.category_id,
            period_type: b.period_type,
            year: b.year,
            month: b.month ?? null,
            limit_amount: b.limit_amount,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }));

          const { error: insErr } = await supabase.from('budgets').insert(payload);
          if (insErr) {
            console.error('Error inserting yearly budget plan:', insErr);
            return { success: false, error: insErr.message };
          }
        }
        return { success: true };
      } catch (err: any) {
        console.error('Error in saveYearlyBudgetPlan:', err);
        return { success: false, error: err.message || 'שגיאה בשמירת התקציב' };
      }
    }
    return { success: true };
  };

  const saveBudgets = async (newBudgets: Budget[]): Promise<{ success: boolean; error?: string }> => {
    setBudgets(newBudgets);
    try {
      localStorage.setItem('demo_budgets', JSON.stringify(newBudgets));
    } catch (e) {
      console.error(e);
    }
    return { success: true };
  };

  const addInvestmentAsset = async (assetData: Omit<InvestmentAsset, 'id' | 'created_at' | 'updated_at'>) => {
    const ticker = String(assetData.ticker || '').trim();
    const secNum = assetData.security_number || (/^\d+$/.test(ticker) ? ticker : undefined);
    const newAsset: InvestmentAsset = {
      ...assetData,
      ticker,
      security_number: secNum,
      id: `inv-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setInvestments((prev) => {
      const updated = [newAsset, ...prev];
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (isSupabaseConfigured && !isDemoMode && activeHousehold) {
      try {
        const details = {
          interest_rate: newAsset.interest_rate,
          interest_type: newAsset.interest_type,
          maturity_date: newAsset.maturity_date,
          next_exit_date: newAsset.next_exit_date,
          original_principal: newAsset.original_principal,
          deposit_start_date: newAsset.deposit_start_date,
          member_name: newAsset.member_name,
          investment_track: newAsset.investment_track,
          monthly_deposit: newAsset.monthly_deposit,
          management_fee_accumulation: newAsset.management_fee_accumulation,
          management_fee_deposit: newAsset.management_fee_deposit,
          liquidity_year: newAsset.liquidity_year,
          is_liquid: newAsset.is_liquid,
          bank_custody_fee_pct: newAsset.bank_custody_fee_pct,
          ...(newAsset.details || {}),
        };
        await supabase.from('investments').insert({
          id: newAsset.id,
          household_id: activeHousehold.id,
          ticker: newAsset.ticker,
          security_number: newAsset.security_number || null,
          name: newAsset.name,
          currency: newAsset.currency,
          current_price: newAsset.current_price,
          asset_type: newAsset.asset_type,
          management_pillar: newAsset.management_pillar || 'meitav',
          institution: newAsset.institution || (newAsset.management_pillar === 'meitav' ? 'מיטב טרייד' : null),
          details,
          tranches: newAsset.tranches,
          created_at: newAsset.created_at,
          updated_at: newAsset.updated_at,
        });
      } catch (err) {
        console.warn('Supabase investments insert warning:', err);
      }
    }
  };

  const updateInvestmentAsset = async (id: string, updates: Partial<InvestmentAsset>) => {
    setInvestments((prev) => {
      const updated = prev.map((a) =>
        a.id === id ? { ...a, ...updates, updated_at: new Date().toISOString() } : a
      );
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const payload: any = { ...updates, updated_at: new Date().toISOString() };
        delete payload.id;
        delete payload.household_id;

        if (
          updates.interest_rate !== undefined ||
          updates.interest_type !== undefined ||
          updates.maturity_date !== undefined ||
          updates.next_exit_date !== undefined ||
          updates.original_principal !== undefined ||
          updates.deposit_start_date !== undefined ||
          updates.member_name !== undefined ||
          updates.investment_track !== undefined ||
          updates.monthly_deposit !== undefined ||
          updates.management_fee_accumulation !== undefined ||
          updates.management_fee_deposit !== undefined ||
          updates.liquidity_year !== undefined ||
          updates.is_liquid !== undefined ||
          updates.bank_custody_fee_pct !== undefined
        ) {
          payload.details = {
            ...(payload.details || {}),
            ...(updates.interest_rate !== undefined ? { interest_rate: updates.interest_rate } : {}),
            ...(updates.interest_type !== undefined ? { interest_type: updates.interest_type } : {}),
            ...(updates.maturity_date !== undefined ? { maturity_date: updates.maturity_date } : {}),
            ...(updates.next_exit_date !== undefined ? { next_exit_date: updates.next_exit_date } : {}),
            ...(updates.original_principal !== undefined ? { original_principal: updates.original_principal } : {}),
            ...(updates.deposit_start_date !== undefined ? { deposit_start_date: updates.deposit_start_date } : {}),
            ...(updates.member_name !== undefined ? { member_name: updates.member_name } : {}),
            ...(updates.investment_track !== undefined ? { investment_track: updates.investment_track } : {}),
            ...(updates.monthly_deposit !== undefined ? { monthly_deposit: updates.monthly_deposit } : {}),
            ...(updates.management_fee_accumulation !== undefined ? { management_fee_accumulation: updates.management_fee_accumulation } : {}),
            ...(updates.management_fee_deposit !== undefined ? { management_fee_deposit: updates.management_fee_deposit } : {}),
            ...(updates.liquidity_year !== undefined ? { liquidity_year: updates.liquidity_year } : {}),
            ...(updates.is_liquid !== undefined ? { is_liquid: updates.is_liquid } : {}),
            ...(updates.bank_custody_fee_pct !== undefined ? { bank_custody_fee_pct: updates.bank_custody_fee_pct } : {}),
          };
        }

        await supabase.from('investments').update(payload).eq('id', id);
      } catch (err) {
        console.warn('Supabase investments update warning:', err);
      }
    }
  };

  const deleteInvestmentAsset = async (id: string) => {
    setInvestments((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        await supabase.from('investments').delete().eq('id', id);
      } catch (err) {
        console.warn('Supabase investments delete warning:', err);
      }
    }
  };

  const addInvestmentTranche = (
    assetId: string,
    trancheData: Omit<InvestmentTranche, 'id'>,
    newCurrentPrice?: number
  ) => {
    const newTranche: InvestmentTranche = {
      ...trancheData,
      id: `tr-${Date.now()}`,
    };
    setInvestments((prev) => {
      const updated = prev.map((a) => {
        if (a.id === assetId) {
          return {
            ...a,
            current_price:
              newCurrentPrice !== undefined && newCurrentPrice > 0 ? newCurrentPrice : a.current_price,
            tranches: sortTranchesByDateDesc([...(a.tranches || []), newTranche]),
            updated_at: new Date().toISOString(),
          };
        }
        return a;
      });
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      if (isSupabaseConfigured && !isDemoMode) {
        const targetAsset = updated.find((a) => a.id === assetId);
        if (targetAsset) {
          supabase.from('investments').update({
            tranches: targetAsset.tranches,
            current_price: targetAsset.current_price,
            updated_at: targetAsset.updated_at || new Date().toISOString(),
          }).eq('id', assetId).then();
        }
      }
      return updated;
    });
  };

  const updateInvestmentTranche = (
    assetId: string,
    trancheId: string,
    updates: Partial<InvestmentTranche>,
    newCurrentPrice?: number,
    trancheIndex?: number
  ) => {
    setInvestments((prev) => {
      const updated = prev.map((a) => {
        if (a.id === assetId) {
          const list = a.tranches || [];
          const updatedTranches = list.map((t, idx) => {
            const isMatch =
              (t.id && (t.id === trancheId || String(t.id) === String(trancheId))) ||
              (trancheIndex !== undefined && trancheIndex >= 0 && idx === trancheIndex) ||
              String(idx) === String(trancheId);

            if (isMatch) {
              return {
                ...t,
                ...updates,
                id: t.id ? String(t.id) : (trancheId || `tr-${Date.now()}-${idx}`),
              };
            }
            return t;
          });

          return {
            ...a,
            current_price:
              newCurrentPrice !== undefined && newCurrentPrice > 0 ? newCurrentPrice : a.current_price,
            tranches: sortTranchesByDateDesc(updatedTranches),
            updated_at: new Date().toISOString(),
          };
        }
        return a;
      });
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      if (isSupabaseConfigured && !isDemoMode) {
        const targetAsset = updated.find((a) => a.id === assetId);
        if (targetAsset) {
          supabase.from('investments').update({
            tranches: targetAsset.tranches,
            current_price: targetAsset.current_price,
            updated_at: targetAsset.updated_at || new Date().toISOString(),
          }).eq('id', assetId).then();
        }
      }
      return updated;
    });
  };

  const deleteInvestmentTranche = (assetId: string, trancheId: string, trancheIndex?: number) => {
    setInvestments((prev) => {
      const updated = prev.map((a) => {
        if (a.id === assetId) {
          const list = a.tranches || [];
          return {
            ...a,
            tranches: sortTranchesByDateDesc(list.filter((t, idx) => {
              const isMatch =
                (t.id && (t.id === trancheId || String(t.id) === String(trancheId))) ||
                (trancheIndex !== undefined && trancheIndex >= 0 && idx === trancheIndex) ||
                String(idx) === String(trancheId);
              return !isMatch;
            })),
            updated_at: new Date().toISOString(),
          };
        }
        return a;
      });
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      if (isSupabaseConfigured && !isDemoMode) {
        const targetAsset = updated.find((a) => a.id === assetId);
        if (targetAsset) {
          supabase.from('investments').update({
            tranches: targetAsset.tranches,
            updated_at: targetAsset.updated_at || new Date().toISOString(),
          }).eq('id', assetId).then();
        }
      }
      return updated;
    });
  };

  const clearDemoData = () => {
    localStorage.setItem('demo_data_cleared', 'true');
    localStorage.setItem('demo_transactions', '[]');
    localStorage.setItem('demo_budgets', '[]');
    localStorage.setItem('demo_savings', '[]');
    setIsDemoDataCleared(true);
    setTransactions([]);
    setBudgets([]);
    setSavings([]);
    setInvestments((prev) => {
      const real = prev.filter(
        (a) =>
          a &&
          a.id &&
          !String(a.id).includes('sample') &&
          a.id !== 'inv-voo' &&
          a.id !== 'inv-nvda' &&
          a.id !== 'inv-ta125'
      );
      try {
        localStorage.setItem('household_investments_data', JSON.stringify(real));
      } catch (e) {}
      return real;
    });
  };

  const restoreDemoData = () => {
    localStorage.removeItem('demo_data_cleared');
    localStorage.removeItem('demo_transactions');
    // Keep user investments safe even if demo is restored
    localStorage.removeItem('demo_budgets');
    localStorage.removeItem('demo_savings');
    setIsDemoDataCleared(false);
    setTransactions(mockTransactions);
    setBudgets(mockBudgets);
    setSavings(mockSavings);
    setInvestments(mockInvestments);
  };

  // Self-heal tranches on mount: ensure every tranche has a unique string id and valid date
  useEffect(() => {
    setInvestments((prev) => {
      let changed = false;
      const healed = prev.map((a) => {
        const seenIds = new Set<string>();
        let assetChanged = false;
        const tranches = (a.tranches || []).map((t, idx) => {
          let idStr = t.id ? String(t.id) : '';
          if (!idStr || seenIds.has(idStr)) {
            idStr = `tr-${a.id}-${idx}-${Date.now()}`;
            assetChanged = true;
          }
          seenIds.add(idStr);
          return {
            ...t,
            id: idStr,
            date: t.date || new Date().toISOString().split('T')[0],
          };
        });
        if (assetChanged) {
          changed = true;
          return { ...a, tranches };
        }
        return a;
      });
      if (changed) {
        try {
          localStorage.setItem('household_investments_data', JSON.stringify(healed));
        } catch (e) {
          console.error(e);
        }
        return healed;
      }
      return prev;
    });
  }, []);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const isDemoModeRef = useRef<boolean>(false);
  useEffect(() => {
    isDemoModeRef.current = isDemoMode;
  }, [isDemoMode]);
  const [activeTab, setActiveTabState] = useState<AuthContextType['activeTab']>(() => {
    try {
      const saved = sessionStorage.getItem('active_tab') || localStorage.getItem('active_tab');
      if (
        saved &&
        [
          'dashboard',
          'transactions',
          'budgets',
          'savings',
          'investments',
          'mappings',
          'schema',
          'import',
          'manual-entry',
          'migration',
          'bank-accounts',
          'system-tables',
          'users',
          'backups',
        ].includes(saved)
      ) {
        return saved as AuthContextType['activeTab'];
      }
    } catch (e) {}
    return 'dashboard';
  });

  const setActiveTab = (tab: AuthContextType['activeTab']) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('active_tab', tab);
      localStorage.setItem('active_tab', tab);
    } catch (e) {}
  };

  // Role & Permissions calculation
  const isSuperUser = Boolean(
    (user?.email && isSuperUserEmail(user.email)) ||
    (user as any)?.user_metadata?.is_super_admin ||
    (user as any)?.app_metadata?.is_super_admin ||
    (user as any)?.role === 'super_admin'
  );

  const currentRole: 'super_admin' | 'owner' | 'admin' | 'user' | 'viewer' = isSuperUser
    ? 'super_admin'
    : activeHousehold?.role === 'owner' || activeHousehold?.created_by === user?.id
    ? 'admin'
    : (activeHousehold?.role as any) === 'admin'
    ? 'admin'
    : (activeHousehold?.role as any) === 'viewer'
    ? 'viewer'
    : 'user';

  const canManageUsers = isSuperUser || currentRole === 'admin' || currentRole === 'super_admin';
  const canEditRecords = isSuperUser || currentRole === 'admin' || currentRole === 'user' || currentRole === 'super_admin';
  const canDeleteRecords = isSuperUser || currentRole === 'admin' || currentRole === 'super_admin';
  const canImportFiles = isSuperUser || currentRole === 'admin' || currentRole === 'super_admin';
  const canManageSystemTables = isSuperUser || currentRole === 'admin' || currentRole === 'super_admin';
  const isReadOnly = currentRole === 'viewer';

  // Show is_hidden exclusion notice banner in dashboard (default: false)
  const [showHiddenNotice, setShowHiddenNoticeState] = useState<boolean>(() => {
    return localStorage.getItem('show_hidden_notice') === 'true';
  });

  const setShowHiddenNotice = (val: boolean) => {
    setShowHiddenNoticeState(val);
    localStorage.setItem('show_hidden_notice', val ? 'true' : 'false');
  };

  // Language & Direction state
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('preferred_language');
    return (saved === 'en' || saved === 'he') ? saved : 'he';
  });

  const dir: 'rtl' | 'ltr' = language === 'he' ? 'rtl' : 'ltr';

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('preferred_language', lang);
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  };

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [language, dir]);

  // One-time self-healing check on mount to ensure existing browsers with legacy demo items get cleaned
  useEffect(() => {
    try {
      const demoTxs = localStorage.getItem('demo_transactions');
      if (demoTxs && (demoTxs.includes('POS TRAN C7718') || demoTxs.includes('tx-8'))) {
        localStorage.removeItem('demo_transactions');
      }
      const rawSnaps = localStorage.getItem('household_investment_snapshots');
      if (rawSnaps) {
        try {
          const parsedSnaps = JSON.parse(rawSnaps);
          if (Array.isArray(parsedSnaps)) {
            const realSnaps = parsedSnaps.filter(
              (s: any) =>
                s &&
                s.id &&
                !String(s.id).includes('sample') &&
                !String(s.id).includes('snap-2026-') &&
                !String(s.id).includes('snap-2025-')
            );
            if (realSnaps.length !== parsedSnaps.length) {
              localStorage.setItem('household_investment_snapshots', JSON.stringify(realSnaps));
            }
          }
        } catch {}
      }
      const rawInvs = localStorage.getItem('household_investments_data');
      if (rawInvs) {
        try {
          const parsedInvs = JSON.parse(rawInvs);
          if (Array.isArray(parsedInvs)) {
            const realInvs = parsedInvs.filter(
              (a: any) =>
                a &&
                a.id &&
                !String(a.id).includes('sample') &&
                a.id !== 'inv-voo' &&
                a.id !== 'inv-nvda' &&
                a.id !== 'inv-ta125'
            );
            if (realInvs.length !== parsedInvs.length) {
              localStorage.setItem('household_investments_data', JSON.stringify(realInvs));
              setInvestments(realInvs);
            }
          }
        } catch {}
      }
    } catch (e) {
      console.error('Self-healing demo cleanup error:', e);
    }
  }, []);

  // Initial Auth Check
  useEffect(() => {
    async function initAuth() {
      try {
        const isExplicitLogout = sessionStorage.getItem('explicit_logout') === 'true';

        if (!isSupabaseConfigured) {
          if (!isExplicitLogout) {
            loginDemo();
          } else {
            setUser(null);
            setIsDemoMode(false);
          }
          return;
        }

        // Check active session from Supabase
        const { data: { session } } = await supabase.auth.getSession();
        if (session && session.user) {
          sessionStorage.removeItem('explicit_logout');
          await loadSupabaseUserData(session.user.id, session.user.email);
        } else {
          // If no active session, stay logged out so LandingHero is rendered
          setUser(null);
          setIsDemoMode(false);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
        setUser(null);
        setIsDemoMode(false);
      } finally {
        setIsLoading(false);
      }
    }

    initAuth();

    // Listen for auth state changes (OAuth Redirects, Logins, Logouts)
    if (isSupabaseConfigured) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
        // If the user is already active in the app (either logged in or in demo mode),
        // completely ignore all background visibility, focus, token refresh, and sign-out events.
        if (userRef.current || isDemoModeRef.current) {
          return;
        }

        if (event === 'SIGNED_IN' && session?.user) {
          try {
            setIsLoading(true);
            await loadSupabaseUserData(session.user.id, session.user.email);
          } finally {
            setIsLoading(false);
          }
        }
      });

      return () => {
        subscription.unsubscribe();
      };
    }
  }, []);

  async function loadSupabaseUserData(userId: string, email?: string) {
    try {
      isDemoModeRef.current = false;
      setIsDemoMode(false);
      // Fetch or Create Profile
      let { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (!profile && email) {
        const { data: newProf } = await supabase
          .from('profiles')
          .insert({
            id: userId,
            email: email,
            full_name: email.split('@')[0],
          })
          .select()
          .single();
        profile = newProf;
      }

      const loadedUser = profile || {
        id: userId,
        email: email || '',
        full_name: email?.split('@')[0] || 'User',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      userRef.current = loadedUser;
      setUser(loadedUser);

      const isUserSuper = Boolean(
        (email && isSuperUserEmail(email)) ||
        (profile as any)?.is_super_admin ||
        (loadedUser as any)?.is_super_admin
      );

      if (isUserSuper) {
        // Super User: Fetch ALL households in the entire database
        const { data: allHhs } = await supabase.from('households').select('*').order('created_at', { ascending: false });
        if (allHhs && allHhs.length > 0) {
          const formattedAll: Household[] = allHhs.map((h: any) => ({
            id: h.id,
            name: h.name,
            currency: h.currency,
            icon: h.icon || 'Home',
            color: h.color || '#4F46E5',
            created_by: h.created_by,
            created_at: h.created_at,
            updated_at: h.updated_at,
            role: 'super_admin',
          }));
          setHouseholds(formattedAll);
          setAllSystemHouseholds(formattedAll);
          const defaultHh = formattedAll[0];
          setActiveHousehold(defaultHh);
          await loadHouseholdDetails(defaultHh.id);
        }
      } else {
        // Regular user: Fetch member households
        const { data: userHouseholds } = await supabase
          .from('households')
          .select('*, household_members(role, is_default)');

        if (userHouseholds && userHouseholds.length > 0) {
          const formattedHouseholds: Household[] = userHouseholds.map((h: any) => ({
            id: h.id,
            name: h.name,
            currency: h.currency,
            icon: h.icon || 'Home',
            color: h.color || '#4F46E5',
            created_by: h.created_by,
            created_at: h.created_at,
            updated_at: h.updated_at,
            role: h.household_members?.[0]?.role || 'user',
          }));
          setHouseholds(formattedHouseholds);
          const defaultHh = formattedHouseholds[0];
          setActiveHousehold(defaultHh);
          await loadHouseholdDetails(defaultHh.id);
        }
      }
    } catch (err) {
      console.error('Failed to load user data from Supabase:', err);
    }
  }

  async function loadHouseholdDetails(householdId: string) {
    try {
      if (user && isSuperUser) {
        try {
          const { data: member } = await supabase
            .from('household_members')
            .select('id')
            .eq('household_id', householdId)
            .eq('user_id', user.id)
            .maybeSingle();

          if (!member) {
            await supabase.from('household_members').upsert({
              household_id: householdId,
              user_id: user.id,
              role: 'owner',
            });
          }
        } catch (e) {
          console.warn('Super user auto-member check warning:', e);
        }
      }

      // Fetch Macro Categories (handle table not found or RLS gracefully)
      try {
        const { data: mcs, error: mcErr } = await supabase
          .from('macro_categories')
          .select('*')
          .eq('household_id', householdId)
          .order('display_order', { ascending: true });
        if (!mcErr && mcs && mcs.length > 0) {
          setMacroCategories(mcs);
        } else {
          setMacroCategories([
            { id: '4e455730-3ae8-4228-9374-d36b10807b03', household_id: householdId, name: 'הוצאות קבועות', type: 'expense', color: '#4F46E5', icon: 'Lock', display_order: 1, created_at: '', updated_at: '' },
            { id: '1814a98e-5ac1-4a92-8fb0-f415d0422bcc', household_id: householdId, name: 'הוצאות משתנות', type: 'expense', color: '#F59E0B', icon: 'ShoppingBag', display_order: 2, created_at: '', updated_at: '' },
            { id: 'f29d04cb-80bd-49a9-9a1d-3fe64afbdfa5', household_id: householdId, name: 'הוצאות עונתיות ומשפחה', type: 'expense', color: '#EC4899', icon: 'Calendar', display_order: 3, created_at: '', updated_at: '' },
            { id: '7f291932-0257-4da3-8e36-32519db187ab', household_id: householdId, name: 'חיסכון והשקעות', type: 'expense', color: '#06B6D4', icon: 'PiggyBank', display_order: 4, created_at: '', updated_at: '' },
            { id: 'c08b0bb3-4a1f-45ee-9b33-8a3b77383478', household_id: householdId, name: 'משכורות והכנסות', type: 'income', color: '#10B981', icon: 'TrendingUp', display_order: 5, created_at: '', updated_at: '' },
          ]);
        }
      } catch (e) {
        console.warn('macro_categories table not queryable yet');
      }

      // Fetch Categories
      const { data: cats } = await supabase
        .from('categories')
        .select('*')
        .eq('household_id', householdId);
      if (cats) setCategories(cats);

      // Fetch Business Mappings
      const { data: bms } = await supabase
        .from('business_mapping')
        .select('*')
        .eq('household_id', householdId);
      if (bms) setBusinessMappings(bms);

      // Fetch Payment Method Mappings
      try {
        const { data: pms, error: pmErr } = await supabase
          .from('payment_method_mappings')
          .select('*')
          .eq('household_id', householdId);
        if (!pmErr && pms && pms.length > 0) {
          setCardMappings(pms);
        } else {
          setCardMappings(DEFAULT_CARD_MAPPINGS.map((c) => ({ ...c, household_id: householdId })));
        }
      } catch (e) {
        console.warn('payment_method_mappings table not queryable yet');
        setCardMappings(DEFAULT_CARD_MAPPINGS.map((c) => ({ ...c, household_id: householdId })));
      }

      // Fetch Transactions
      const { data: txs } = await supabase
        .from('transactions')
        .select('*')
        .eq('household_id', householdId)
        .order('date', { ascending: false });
      if (txs) setTransactions(txs);

      // Fetch Budgets
      const { data: bgs } = await supabase
        .from('budgets')
        .select('*')
        .eq('household_id', householdId);
      if (bgs) setBudgets(bgs);

      // Fetch Savings
      const { data: savs } = await supabase
        .from('savings')
        .select('*')
        .eq('household_id', householdId)
        .order('year', { ascending: false });
      if (savs) setSavings(savs);

      // Fetch Investments from Supabase
      try {
        const { data: invs, error: invErr } = await supabase
          .from('investments')
          .select('*')
          .eq('household_id', householdId);

        if (!invErr && invs) {
          if (invs.length > 0) {
            const formattedInvs: InvestmentAsset[] = invs.map((inv: any) => {
              const ticker = String(inv.ticker || '').trim();
              const secNum = inv.security_number || (/^\d+$/.test(ticker) ? ticker : null);
              const pillar = inv.management_pillar || (inv.details && inv.details.management_pillar) || 'meitav';
              return {
                ...inv,
                management_pillar: pillar,
                institution: inv.institution || (inv.details && inv.details.institution) || (pillar === 'meitav' ? 'מיטב טרייד' : undefined),
                ...(inv.details || {}),
                security_number: secNum,
                tranches: inv.tranches ? sortTranchesByDateDesc(inv.tranches) : [],
              };
            });
            setInvestments(formattedInvs);
            localStorage.setItem('household_investments_data', JSON.stringify(formattedInvs));
          } else {
            // DB is empty for this household: check if user has local investments and auto-upload them
            const rawInvs = localStorage.getItem('household_investments_data');
            if (rawInvs) {
              const localParsed = JSON.parse(rawInvs);
              if (Array.isArray(localParsed) && localParsed.length > 0) {
                const toUpload = localParsed.map((a: any) => {
                  const ticker = String(a.ticker || '').trim();
                  const secNum = a.security_number || (/^\d+$/.test(ticker) ? ticker : null);
                  return {
                    id: a.id,
                    household_id: householdId,
                    ticker: a.ticker,
                    security_number: secNum,
                    name: a.name,
                    currency: a.currency,
                    current_price: a.current_price,
                    asset_type: a.asset_type,
                    tranches: a.tranches ? sortTranchesByDateDesc(a.tranches) : [],
                    created_at: a.created_at || new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  };
                });
                const { error: upErr } = await supabase.from('investments').upsert(toUpload);
                if (!upErr) {
                  console.log('✅ Auto-synced local investments to Supabase DB');
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn('investments query from Supabase info:', e);
      }
    } catch (err) {
      console.error('Error loading household details:', err);
    }
  }

  const loginWithOAuth = async (provider: OAuthProvider) => {
    setIsLoading(true);
    try {
      if (!isSupabaseConfigured) {
        // Fallback to demo mode if keys not entered yet
        loginDemo();
        return { success: true };
      }
      const { error } = await signInWithSocialOAuth(provider);
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'OAuth error' };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      if (!isSupabaseConfigured) {
        return { success: false, error: 'Database is not configured' };
      }
      const { data, error } = await signInWithEmail(email, password);
      if (error) {
        return { success: false, error: error.message };
      }
      if (data?.user) {
        await loadSupabaseUserData(data.user.id, data.user.email);
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login error' };
    } finally {
      setIsLoading(false);
    }
  };

  const loginDemo = (userName: string = 'Micha') => {
    sessionStorage.removeItem('explicit_logout');
    isDemoModeRef.current = true;
    setIsDemoMode(true);
    const demoUser = { ...mockProfile, full_name: userName, email: 'michael.liarzi@gmail.com' };
    userRef.current = demoUser;
    setUser(demoUser);
    setHouseholds(mockHouseholds);
    setAllSystemHouseholds(mockHouseholds);
    setActiveHousehold(mockHouseholds[0]);
    setHouseholdMembers(mockHouseholdMembers);
    setMacroCategories(mockMacroCategories);
    setCategories(mockCategories);
    setBusinessMappings(mockBusinessMappings);
    setCardMappings(mockCardMappings);
    const isCleared = localStorage.getItem('demo_data_cleared') !== 'false';
    if (isCleared) {
      setTransactions([]);
      setBudgets([]);
      setSavings([]);
      const savedUserInvs = localStorage.getItem('household_investments_data');
      if (savedUserInvs) {
        try {
          const parsed = JSON.parse(savedUserInvs);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setInvestments(parsed);
          }
        } catch (e) {}
      }
      setIsLoading(false);
      return;
    }

    const savedDemoTxs = localStorage.getItem('demo_transactions');
    if (savedDemoTxs) {
      try {
        setTransactions(JSON.parse(savedDemoTxs));
      } catch (e) {
        setTransactions(mockTransactions);
      }
    } else {
      setTransactions(mockTransactions);
    }

    setBudgets(mockBudgets);
    setSavings(mockSavings);
    setIsLoading(false);
  };

  const logout = async () => {
    userRef.current = null;
    isDemoModeRef.current = false;
    setIsLoading(true);
    sessionStorage.setItem('explicit_logout', 'true');
    if (isSupabaseConfigured) {
      await signOutUser();
    }
    setUser(null);
    setHouseholds([]);
    setAllSystemHouseholds([]);
    setActiveHousehold(null);
    setHouseholdMembers([]);
    setMacroCategories([]);
    setCategories([]);
    setBusinessMappings([]);
    setCardMappings([]);
    setTransactions([]);
    setBudgets([]);
    setSavings([]);
    setIsDemoMode(false);
    setIsLoading(false);
    setActiveTab('dashboard');
  };

  const switchHousehold = (householdId: string) => {
    const target = households.find((h) => h.id === householdId);
    if (target) {
      setActiveHousehold(target);
      if (isSupabaseConfigured && !isDemoMode) {
        loadHouseholdDetails(target.id);
      }
    }
  };

  // Soft delete / hide toggle
  const toggleTransactionVisibility = async (id: string): Promise<boolean> => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return false;
    const newHiddenState = !target.is_hidden;
    const previousTransactions = [...transactions];
    const updatedTxs = transactions.map((tx) => (tx.id === id ? { ...tx, is_hidden: newHiddenState } : tx));

    setTransactions(updatedTxs);

    if (isDemoMode) {
      localStorage.setItem('demo_transactions', JSON.stringify(updatedTxs));
      return true;
    }

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const { error } = await supabase
          .from('transactions')
          .update({ is_hidden: newHiddenState, updated_at: new Date().toISOString() })
          .eq('id', id);

        if (error) {
          console.error('❌ Failed to update transaction visibility in DB:', error);
          setTransactions(previousTransactions);
          alert(language === 'he' ? `שגיאה בעדכון ב-DB: ${error.message}` : `DB update failed: ${error.message}`);
          return false;
        }
        return true;
      } catch (err: any) {
        console.error('❌ Exception in toggleTransactionVisibility:', err);
        setTransactions(previousTransactions);
        return false;
      }
    }
    return true;
  };

  const updateTransaction = async (id: string, updates: Partial<Transaction>): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const previousTransactions = [...transactions];
    const updatedTxs = transactions.map((tx) =>
      tx.id === id ? { ...tx, ...updates, updated_at: nowIso } : tx
    );

    setTransactions(updatedTxs);

    if (isDemoMode) {
      localStorage.setItem('demo_transactions', JSON.stringify(updatedTxs));
      return true;
    }

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const payload: any = { ...updates, updated_at: nowIso };
        delete payload.id;
        delete payload.household_id;
        delete payload.created_at;
        delete payload.created_by;

        const { error } = await supabase
          .from('transactions')
          .update(payload)
          .eq('id', id);

        if (error) {
          console.error('❌ Failed to update transaction in DB:', error);
          setTransactions(previousTransactions);
          alert(language === 'he' ? `שגיאה בעדכון התנועה ב-DB: ${error.message}` : `DB update failed: ${error.message}`);
          return false;
        }
        return true;
      } catch (err: any) {
        console.error('❌ Exception in updateTransaction:', err);
        setTransactions(previousTransactions);
        return false;
      }
    }
    return true;
  };

  const deleteTransaction = async (id: string): Promise<boolean> => {
    const previousTransactions = [...transactions];
    const updatedTxs = transactions.filter((tx) => tx.id !== id);

    setTransactions(updatedTxs);

    if (isDemoMode) {
      localStorage.setItem('demo_transactions', JSON.stringify(updatedTxs));
      return true;
    }

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const { error, count } = await supabase
          .from('transactions')
          .delete({ count: 'exact' })
          .eq('id', id);

        if (error) {
          console.error('❌ Failed to delete transaction from DB:', error);
          setTransactions(previousTransactions);
          alert(language === 'he' ? `שגיאה במחיקת התנועה ב-DB: ${error.message}` : `DB delete failed: ${error.message}`);
          return false;
        }
        console.log(`✅ Transaction ${id} successfully deleted from DB on NAS. Rows affected: ${count}`);
        return true;
      } catch (err: any) {
        console.error('❌ Exception in deleteTransaction:', err);
        setTransactions(previousTransactions);
        alert(language === 'he' ? 'שגיאת תקשורת במחיקת תנועה מול מסד הנתונים' : 'Database communication error during deletion');
        return false;
      }
    }
    return true;
  };

  const addTransaction = async (tx: Partial<Transaction>, skipDbInsert: boolean = false): Promise<boolean> => {
    if (!activeHousehold) return false;
    const newTx: Transaction = {
      id: tx.id || generateUUID(),
      household_id: activeHousehold.id,
      date: tx.date || new Date().toISOString().split('T')[0],
      amount: tx.amount || 0,
      category_id: tx.category_id || null,
      transaction_type: tx.transaction_type || 'expense',
      payee_name: tx.payee_name || 'Manual Entry',
      original_description: tx.original_description,
      payment_method: tx.payment_method || 'credit_card',
      card_last_digits: tx.card_last_digits,
      is_hidden: tx.is_hidden ?? false,
      notes: tx.notes,
      created_by: user?.id || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const previousTransactions = [...transactions];
    const updatedTxs = [newTx, ...transactions];

    setTransactions(updatedTxs);

    if (isDemoMode) {
      localStorage.setItem('demo_transactions', JSON.stringify(updatedTxs));
      return true;
    }

    if (isSupabaseConfigured && !isDemoMode && !skipDbInsert) {
      try {
        const { error } = await supabase
          .from('transactions')
          .insert({
            id: newTx.id,
            household_id: activeHousehold.id,
            date: newTx.date,
            amount: newTx.amount,
            category_id: newTx.category_id,
            transaction_type: newTx.transaction_type,
            payee_name: newTx.payee_name,
            original_description: newTx.original_description,
            payment_method: newTx.payment_method,
            card_last_digits: newTx.card_last_digits,
            is_hidden: newTx.is_hidden,
            notes: newTx.notes,
          });

        if (error) {
          console.error('❌ Failed to insert transaction to DB:', error);
          setTransactions(previousTransactions);
          alert(language === 'he' ? `שגיאה בהוספת תנועה ב-DB: ${error.message}` : `DB insert failed: ${error.message}`);
          return false;
        }
        return true;
      } catch (err: any) {
        console.error('❌ Exception in addTransaction:', err);
        setTransactions(previousTransactions);
        return false;
      }
    }
    return true;
  };

  const addBatchTransactions = (txs: Transaction[], skipDbInsert: boolean = false) => {
    if (!activeHousehold) return;
    const mappedTxs = txs.map((tx) => ({
      ...tx,
      id: tx.id && tx.id.length > 20 ? tx.id : generateUUID(),
      household_id: activeHousehold.id,
      is_hidden: tx.is_hidden ?? false,
    }));

    const updatedTxs = [...mappedTxs, ...transactions];
    setTransactions(updatedTxs);

    if (isDemoMode) {
      localStorage.setItem('demo_transactions', JSON.stringify(updatedTxs));
      return;
    }

    if (isSupabaseConfigured && !isDemoMode && !skipDbInsert) {
      supabase
        .from('transactions')
        .insert(
          mappedTxs.map((tx) => ({
            id: tx.id,
            household_id: activeHousehold.id,
            date: tx.date,
            amount: tx.amount,
            category_id: tx.category_id,
            transaction_type: tx.transaction_type,
            payee_name: tx.payee_name,
            original_description: tx.original_description,
            payment_method: tx.payment_method,
            card_last_digits: tx.card_last_digits,
            is_hidden: false,
            notes: tx.notes,
          }))
        )
        .then();
    }
  };

  const addHousehold = async (
    name: string,
    currency: string = 'ILS',
    icon: string = 'Home',
    color: string = '#4F46E5'
  ): Promise<Household | null> => {
    const newHh: Household = {
      id: generateUUID(),
      name: name.trim(),
      currency,
      icon,
      color,
      created_by: user?.id || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      role: 'owner',
      members_count: 1,
    };
    setHouseholds((prev) => [...prev, newHh]);
    setAllSystemHouseholds((prev) => [...prev, newHh]);
    setActiveHousehold(newHh);

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const { data, error } = await supabase
          .from('households')
          .insert({ id: newHh.id, name: newHh.name, currency, icon, color })
          .select()
          .single();

        if (error) {
          // If icon/color columns are not yet in Supabase schema, retry with just base fields
          if (error.message?.includes('column')) {
            await supabase
              .from('households')
              .insert({ id: newHh.id, name: newHh.name, currency })
              .select()
              .single();
          } else {
            throw error;
          }
        }

        if (user?.id) {
          await supabase.from('household_members').insert({
            household_id: newHh.id,
            user_id: user.id,
            role: 'owner',
            is_default: false,
          });
        }
        await seedDefaultHouseholdData(newHh.id);
        if (data) {
          await loadSupabaseUserData(user!.id, user!.email);
        }
      } catch (err) {
        console.error('Failed to create household in Supabase:', err);
      }
    } else {
      await seedDefaultHouseholdData(newHh.id);
    }
    return newHh;
  };

  const createHouseholdAsSuperUser = async (
    name: string,
    currency: string = 'ILS',
    icon: string = 'Home',
    color: string = '#4F46E5'
  ): Promise<Household | null> => {
    return addHousehold(name, currency, icon, color);
  };

  const updateHousehold = async (
    householdId: string,
    updates: { name?: string; icon?: string; currency?: string; color?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const updatedName = updates.name !== undefined ? updates.name.trim() : undefined;
    const nowIso = new Date().toISOString();

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === householdId
          ? { ...h, ...updates, ...(updatedName ? { name: updatedName } : {}), updated_at: nowIso }
          : h
      )
    );
    setAllSystemHouseholds((prev) =>
      prev.map((h) =>
        h.id === householdId
          ? { ...h, ...updates, ...(updatedName ? { name: updatedName } : {}), updated_at: nowIso }
          : h
      )
    );
    setActiveHousehold((prev) =>
      prev && prev.id === householdId
        ? { ...prev, ...updates, ...(updatedName ? { name: updatedName } : {}), updated_at: nowIso }
        : prev
    );

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const updatePayload: any = { updated_at: nowIso };
        if (updatedName) updatePayload.name = updatedName;
        if (updates.icon) updatePayload.icon = updates.icon;
        if (updates.currency) updatePayload.currency = updates.currency;
        if (updates.color) updatePayload.color = updates.color;

        const { error } = await supabase
          .from('households')
          .update(updatePayload)
          .eq('id', householdId);

        if (error) {
          console.warn('Error updating household in Supabase:', error);
          if (error.message?.includes('column') && updatedName) {
            await supabase
              .from('households')
              .update({ name: updatedName, updated_at: nowIso })
              .eq('id', householdId);
          }
        }
      } catch (err: any) {
        console.error('Failed to update household in Supabase:', err);
        return { success: false, error: err.message || 'Database error' };
      }
    }
    return { success: true };
  };

  // Household Member Management
  const fetchHouseholdMembers = async (householdId: string): Promise<HouseholdMember[]> => {
    if (!isSupabaseConfigured || isDemoMode) {
      const filtered = mockHouseholdMembers.filter((m) => m.household_id === householdId || m.household_id === 'hh-main');
      setHouseholdMembers(filtered);
      return filtered;
    }
    try {
      const { data, error } = await supabase
        .from('household_members')
        .select('*, profiles(id, email, full_name, avatar_url)')
        .eq('household_id', householdId);

      if (error) {
        console.warn('Error fetching household members:', error);
        return [];
      }
      const formatted: HouseholdMember[] = (data || []).map((m: any) => ({
        id: m.id,
        household_id: m.household_id,
        user_id: m.user_id,
        role: m.role || 'user',
        is_default: m.is_default || false,
        joined_at: m.joined_at || m.created_at || new Date().toISOString(),
        email: m.profiles?.email || m.email || '',
        full_name: m.profiles?.full_name || m.full_name || m.profiles?.email?.split('@')[0] || 'User',
      }));
      setHouseholdMembers(formatted);
      return formatted;
    } catch (err) {
      console.error('Failed to fetch household members:', err);
      return [];
    }
  };

  const addHouseholdMember = async (
    householdId: string,
    email: string,
    role: MemberRole,
    fullName?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) return { success: false, error: 'Email is required' };

    const newMember: HouseholdMember = {
      id: generateUUID(),
      household_id: householdId,
      user_id: generateUUID(),
      role: role === 'super_admin' ? 'admin' : role,
      is_default: false,
      joined_at: new Date().toISOString(),
      email: trimmedEmail,
      full_name: fullName?.trim() || trimmedEmail.split('@')[0],
    };

    setHouseholdMembers((prev) => [...prev, newMember]);

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        // Check if profile exists with this email
        let targetUserId: string | null = null;
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', trimmedEmail)
          .maybeSingle();

        if (existingProfile) {
          targetUserId = existingProfile.id;
        } else {
          // Insert placeholder profile
          const placeholderId = generateUUID();
          const { data: createdProf, error: profErr } = await supabase
            .from('profiles')
            .insert({
              id: placeholderId,
              email: trimmedEmail,
              full_name: fullName?.trim() || trimmedEmail.split('@')[0],
            })
            .select()
            .maybeSingle();
          if (!profErr && createdProf) {
            targetUserId = createdProf.id;
          }
        }

        if (targetUserId) {
          const { error: insertErr } = await supabase.from('household_members').insert({
            household_id: householdId,
            user_id: targetUserId,
            role: role === 'super_admin' ? 'admin' : role,
          });
          if (insertErr) throw insertErr;
        }
      } catch (err: any) {
        console.error('Error adding household member in Supabase:', err);
        return { success: false, error: err.message || 'Database error' };
      }
    }
    return { success: true };
  };

  const updateMemberRole = async (
    memberId: string,
    newRole: MemberRole
  ): Promise<{ success: boolean; error?: string }> => {
    setHouseholdMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m))
    );
    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const { error } = await supabase
          .from('household_members')
          .update({ role: newRole })
          .eq('id', memberId);
        if (error) throw error;
      } catch (err: any) {
        console.error('Error updating member role in Supabase:', err);
        return { success: false, error: err.message };
      }
    }
    return { success: true };
  };

  const removeHouseholdMember = async (
    memberId: string
  ): Promise<{ success: boolean; error?: string }> => {
    setHouseholdMembers((prev) => prev.filter((m) => m.id !== memberId));
    if (isSupabaseConfigured && !isDemoMode) {
      try {
        const { error } = await supabase
          .from('household_members')
          .delete()
          .eq('id', memberId);
        if (error) throw error;
      } catch (err: any) {
        console.error('Error removing member from Supabase:', err);
        return { success: false, error: err.message };
      }
    }
    return { success: true };
  };

  // Macro Category Management
  const addMacroCategory = (
    name: string,
    type: 'expense' | 'income',
    color?: string,
    icon?: string,
    displayOrder?: number
  ) => {
    if (!activeHousehold) return;
    const newMacro: MacroCategory = {
      id: generateUUID(),
      household_id: activeHousehold.id,
      name: name.trim(),
      type,
      color: color || (type === 'income' ? '#10B981' : '#4F46E5'),
      icon: icon || (type === 'income' ? 'Briefcase' : 'ShoppingBag'),
      display_order: displayOrder ?? (macroCategories.length + 1),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setMacroCategories((prev) => [...prev, newMacro]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('macro_categories').insert(newMacro).then();
    }
  };

  const updateMacroCategory = (
    id: string,
    name: string,
    color?: string,
    icon?: string,
    displayOrder?: number
  ) => {
    setMacroCategories((prev) =>
      prev.map((mc) =>
        mc.id === id
          ? {
              ...mc,
              name: name.trim(),
              ...(color ? { color } : {}),
              ...(icon ? { icon } : {}),
              ...(displayOrder !== undefined ? { display_order: displayOrder } : {}),
              updated_at: new Date().toISOString(),
            }
          : mc
      )
    );

    if (isSupabaseConfigured && !isDemoMode) {
      supabase
        .from('macro_categories')
        .update({
          name: name.trim(),
          ...(color ? { color } : {}),
          ...(icon ? { icon } : {}),
          ...(displayOrder !== undefined ? { display_order: displayOrder } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .then();
    }
  };

  const reorderMacroCategories = (orderedIds: string[]) => {
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));

    const now = new Date().toISOString();
    const updatedList = macroCategories
      .map((mc) => {
        const newOrder = orderMap.get(mc.id);
        return newOrder !== undefined
          ? { ...mc, display_order: newOrder, updated_at: now }
          : mc;
      })
      .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

    setMacroCategories(updatedList);

    if (isSupabaseConfigured && !isDemoMode) {
      updatedList.forEach((mc) => {
        if (orderMap.has(mc.id)) {
          supabase
            .from('macro_categories')
            .update({ display_order: mc.display_order, updated_at: now })
            .eq('id', mc.id)
            .then();
        }
      });
    }
  };

  const saveUserViewPreferences = (scopeKey: string, prefs: Record<string, any>) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    const nextPrefs = {
      ...(currentUser.view_preferences || {}),
      [scopeKey]: prefs,
    };
    const updatedUser = {
      ...currentUser,
      view_preferences: nextPrefs,
      updated_at: new Date().toISOString(),
    };
    userRef.current = updatedUser;
    setUser(updatedUser);

    if (isSupabaseConfigured && !isDemoMode && currentUser.id) {
      supabase
        .from('profiles')
        .update({
          view_preferences: nextPrefs,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentUser.id)
        .then(({ error }) => {
          if (error) {
            console.warn('Could not persist view_preferences to Supabase:', error.message);
          }
        });
    }
  };

  const deleteMacroCategory = (id: string) => {
    setMacroCategories((prev) => prev.filter((mc) => mc.id !== id));

    // Clear macro_category_id reference on any categories that had it
    setCategories((prev) =>
      prev.map((c) => (c.macro_category_id === id ? { ...c, macro_category_id: null } : c))
    );

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('macro_categories').delete().eq('id', id).then();
    }
  };

  const batchAddMacroCategories = (macros: Partial<MacroCategory>[]) => {
    if (!activeHousehold) return;
    const newMacros: MacroCategory[] = macros.map((m, i) => ({
      id: m.id || generateUUID(),
      household_id: activeHousehold.id,
      name: (m.name || '').trim(),
      type: m.type || 'expense',
      color: m.color || (m.type === 'income' ? '#10B981' : '#4F46E5'),
      icon: m.icon || (m.type === 'income' ? 'Briefcase' : 'ShoppingBag'),
      display_order: m.display_order ?? (macroCategories.length + i + 1),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    setMacroCategories((prev) => [...prev, ...newMacros]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('macro_categories').insert(newMacros).then();
    }
  };

  // Category Management
  const addCategory = (
    name: string,
    type: 'expense' | 'income',
    color?: string,
    icon?: string,
    macroCategoryId?: string | null,
    parentId?: string | null
  ) => {
    if (!activeHousehold) return;
    const newCat: Category = {
      id: generateUUID(),
      household_id: activeHousehold.id,
      name: name.trim(),
      type,
      color: color || (type === 'income' ? '#10B981' : '#4F46E5'),
      icon: icon || (type === 'income' ? 'briefcase' : 'tag'),
      macro_category_id: macroCategoryId || null,
      parent_id: parentId || null,
      is_system: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setCategories((prev) => [...prev, newCat]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('categories').insert(newCat).then();
    }
  };

  const updateCategory = (
    id: string,
    name: string,
    color?: string,
    icon?: string,
    macroCategoryId?: string | null,
    parentId?: string | null
  ) => {
    setCategories((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              name: name.trim(),
              ...(color ? { color } : {}),
              ...(icon ? { icon } : {}),
              macro_category_id: macroCategoryId !== undefined ? macroCategoryId : c.macro_category_id,
              parent_id: parentId !== undefined ? parentId : c.parent_id,
              updated_at: new Date().toISOString(),
            }
          : c
      )
    );

    if (isSupabaseConfigured && !isDemoMode) {
      supabase
        .from('categories')
        .update({
          name: name.trim(),
          ...(color ? { color } : {}),
          ...(icon ? { icon } : {}),
          ...(macroCategoryId !== undefined ? { macro_category_id: macroCategoryId } : {}),
          ...(parentId !== undefined ? { parent_id: parentId } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .then();
    }
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('categories').delete().eq('id', id).then();
    }
  };

  const batchAddCategories = (cats: Partial<Category>[]) => {
    if (!activeHousehold) return;
    const newCats: Category[] = cats.map((c, i) => ({
      id: c.id || generateUUID(),
      household_id: activeHousehold.id,
      name: (c.name || '').trim(),
      type: c.type || 'expense',
      color: c.color || (c.type === 'income' ? '#10B981' : '#4F46E5'),
      icon: c.icon || (c.type === 'income' ? 'briefcase' : 'tag'),
      macro_category_id: c.macro_category_id || null,
      is_system: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    setCategories((prev) => [...prev, ...newCats]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('categories').insert(newCats).then();
    }
  };

  // Business Mapping Management
  const addBusinessMapping = (pattern: string, categoryId: string) => {
    if (!activeHousehold) return;
    const newMapping: BusinessMapping = {
      id: generateUUID(),
      household_id: activeHousehold.id,
      pattern: pattern.toUpperCase(),
      category_id: categoryId,
      priority: 10,
      is_regex: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setBusinessMappings((prev) => [newMapping, ...prev]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('business_mapping').insert(newMapping).then();
    }
  };

  const updateBusinessMapping = (id: string, pattern: string, categoryId: string) => {
    setBusinessMappings((prev) =>
      prev.map((bm) =>
        bm.id === id
          ? {
              ...bm,
              pattern: pattern.toUpperCase(),
              category_id: categoryId,
              updated_at: new Date().toISOString(),
            }
          : bm
      )
    );

    if (isSupabaseConfigured && !isDemoMode) {
      supabase
        .from('business_mapping')
        .update({
          pattern: pattern.toUpperCase(),
          category_id: categoryId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .then();
    }
  };

  const deleteBusinessMapping = (id: string) => {
    setBusinessMappings((prev) => prev.filter((bm) => bm.id !== id));

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('business_mapping').delete().eq('id', id).then();
    }
  };

  const batchAddBusinessMappings = (mappings: { pattern: string; category_id: string }[]) => {
    if (!activeHousehold) return;
    const newMappings: BusinessMapping[] = mappings.map((m, i) => ({
      id: generateUUID(),
      household_id: activeHousehold.id,
      pattern: m.pattern.toUpperCase().trim(),
      category_id: m.category_id,
      priority: 10,
      is_regex: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    setBusinessMappings((prev) => [...newMappings, ...prev]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('business_mapping').insert(newMappings).then();
    }
  };

  // Card / Payment Method Mapping Management
  const addCardMapping = (
    rawPattern: string,
    displayName: string,
    lastDigits?: string,
    color?: string
  ) => {
    if (!activeHousehold) return;
    const newCardMapping: CardMapping = {
      id: generateUUID(),
      household_id: activeHousehold.id,
      raw_pattern: rawPattern.trim(),
      display_name: displayName.trim(),
      card_last_digits: lastDigits || null,
      payment_type: 'credit_card',
      color: color || '#4F46E5',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setCardMappings((prev) => [newCardMapping, ...prev]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('payment_method_mappings').insert(newCardMapping).then();
    }
  };

  const updateCardMapping = (
    id: string,
    rawPattern: string,
    displayName: string,
    lastDigits?: string,
    color?: string
  ) => {
    setCardMappings((prev) =>
      prev.map((cm) =>
        cm.id === id
          ? {
              ...cm,
              raw_pattern: rawPattern.trim(),
              display_name: displayName.trim(),
              card_last_digits: lastDigits || cm.card_last_digits,
              ...(color ? { color } : {}),
              updated_at: new Date().toISOString(),
            }
          : cm
      )
    );

    if (isSupabaseConfigured && !isDemoMode) {
      supabase
        .from('payment_method_mappings')
        .update({
          raw_pattern: rawPattern.trim(),
          display_name: displayName.trim(),
          card_last_digits: lastDigits,
          ...(color ? { color } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .then();
    }
  };

  const deleteCardMapping = (id: string) => {
    setCardMappings((prev) => prev.filter((cm) => cm.id !== id));

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('payment_method_mappings').delete().eq('id', id).then();
    }
  };

  const batchAddCardMappings = (mappings: Partial<CardMapping>[]) => {
    if (!activeHousehold) return;
    const newItems: CardMapping[] = mappings.map((m, i) => ({
      id: m.id || generateUUID(),
      household_id: activeHousehold.id,
      raw_pattern: (m.raw_pattern || '').trim(),
      display_name: (m.display_name || m.raw_pattern || '').trim(),
      card_last_digits: m.card_last_digits || null,
      payment_type: m.payment_type || 'credit_card',
      color: m.color || '#4F46E5',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    setCardMappings((prev) => [...newItems, ...prev]);

    if (isSupabaseConfigured && !isDemoMode) {
      supabase.from('payment_method_mappings').insert(newItems).then();
    }
  };

  // Seed default Israeli household classification system tables
  const seedDefaultHouseholdData = async (targetHouseholdId?: string) => {
    const hhId = targetHouseholdId || activeHousehold?.id;
    if (!hhId) return;

    // 1. Create standard Macro Categories with valid UUIDs
    const mcFixedId = generateUUID();
    const mcVarId = generateUUID();
    const mcSeasonId = generateUUID();
    const mcSalaryId = generateUUID();
    const mcExtraId = generateUUID();

    const newMacros: MacroCategory[] = [
      {
        id: mcFixedId,
        household_id: hhId,
        name: 'הוצאות קבועות (דיור, רכב, ביטוח)',
        type: 'expense',
        color: '#4F46E5',
        icon: 'Lock',
        display_order: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: mcVarId,
        household_id: hhId,
        name: 'הוצאות משתנות (מזון, בילויים, קניות)',
        type: 'expense',
        color: '#F59E0B',
        icon: 'ShoppingBag',
        display_order: 2,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: mcSeasonId,
        household_id: hhId,
        name: 'הוצאות עונתיות, נופש ושנתיות',
        type: 'expense',
        color: '#EC4899',
        icon: 'Calendar',
        display_order: 3,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: mcSalaryId,
        household_id: hhId,
        name: 'משכורות והכנסות עיקריות',
        type: 'income',
        color: '#10B981',
        icon: 'Briefcase',
        display_order: 4,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: mcExtraId,
        household_id: hhId,
        name: 'קצבאות, מענקים והכנסות נוספות',
        type: 'income',
        color: '#06B6D4',
        icon: 'Gift',
        display_order: 5,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    // 2. Create standard Categories linked to Macro Categories
    const catSuper = { id: generateUUID(), household_id: hhId, name: 'Groceries & Supermarket', type: 'expense' as const, color: '#10B981', icon: 'shopping-cart', macro_category_id: mcVarId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catHousing = { id: generateUUID(), household_id: hhId, name: 'Housing & Rent', type: 'expense' as const, color: '#4F46E5', icon: 'home', macro_category_id: mcFixedId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catTrans = { id: generateUUID(), household_id: hhId, name: 'Transportation & Fuel', type: 'expense' as const, color: '#F59E0B', icon: 'car', macro_category_id: mcFixedId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catHealth = { id: generateUUID(), household_id: hhId, name: 'Healthcare & Pharmacy', type: 'expense' as const, color: '#EC4899', icon: 'activity', macro_category_id: mcFixedId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catDining = { id: generateUUID(), household_id: hhId, name: 'Restaurants & Cafes', type: 'expense' as const, color: '#F97316', icon: 'utensils', macro_category_id: mcVarId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catVacation = { id: generateUUID(), household_id: hhId, name: 'Vacation & Flights', type: 'expense' as const, color: '#8B5CF6', icon: 'plane', macro_category_id: mcSeasonId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catShopping = { id: generateUUID(), household_id: hhId, name: 'Shopping & Electronics', type: 'expense' as const, color: '#06B6D4', icon: 'gift', macro_category_id: mcVarId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catSalary = { id: generateUUID(), household_id: hhId, name: 'Salary & Primary Income', type: 'income' as const, color: '#10B981', icon: 'briefcase', macro_category_id: mcSalaryId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const catBenefits = { id: generateUUID(), household_id: hhId, name: 'Child Allowance & Grants', type: 'income' as const, color: '#3B82F6', icon: 'dollar-sign', macro_category_id: mcExtraId, is_system: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };

    const newCats: Category[] = [catSuper, catHousing, catTrans, catHealth, catDining, catVacation, catShopping, catSalary, catBenefits];

    // 3. Create Business Mappings
    const newBms: BusinessMapping[] = [
      { id: generateUUID(), household_id: hhId, pattern: 'SHUFERSAL', category_id: catSuper.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'PAZ', category_id: catTrans.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'SUPER-PHARM', category_id: catHealth.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'WOLT', category_id: catDining.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'AM:PM', category_id: catSuper.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'VICTORY', category_id: catSuper.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'TEN', category_id: catTrans.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, pattern: 'SONOL', category_id: catTrans.id, priority: 10, is_regex: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    ];

    // 4. Create Card Mappings
    const newCards: CardMapping[] = [
      { id: generateUUID(), household_id: hhId, raw_pattern: 'כרטיס כאל ויזה 1234', display_name: 'ויזה כאל זהב (אישי)', card_last_digits: '1234', payment_type: 'credit_card', color: '#4F46E5', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, raw_pattern: 'ישראכרט 9876', display_name: 'מאסטרקארד משותף', card_last_digits: '9876', payment_type: 'credit_card', color: '#10B981', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: generateUUID(), household_id: hhId, raw_pattern: 'עו"ש לאומי', display_name: 'עו״ש בנק לאומי', card_last_digits: null, payment_type: 'bank_transfer', color: '#06B6D4', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    ];

    if (!targetHouseholdId || targetHouseholdId === activeHousehold?.id) {
      setMacroCategories((prev) => [...prev, ...newMacros]);
      setCategories((prev) => [...prev, ...newCats]);
      setBusinessMappings((prev) => [...prev, ...newBms]);
      setCardMappings((prev) => [...prev, ...newCards]);
    }

    if (isSupabaseConfigured && !isDemoMode) {
      try {
        await supabase.from('macro_categories').insert(newMacros);
        await supabase.from('categories').insert(newCats);
        await supabase.from('business_mapping').insert(newBms);
        await supabase.from('payment_method_mappings').insert(newCards);
      } catch (err) {
        console.error('Error seeding to Supabase:', err);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        households,
        activeHousehold,
        householdMembers,
        isSuperUser,
        currentRole,
        canManageUsers,
        canEditRecords,
        canDeleteRecords,
        canImportFiles,
        canManageSystemTables,
        isReadOnly,
        allSystemHouseholds,
        macroCategories,
        categories,
        businessMappings,
        cardMappings,
        transactions,
        budgets,
        savings,
        isLoading,
        isDemoMode,
        isSupabaseReady: isSupabaseConfigured,
        language,
        setLanguage,
        dir,
        activeTab,
        setActiveTab,
        loginWithOAuth,
        loginWithEmail,
        loginDemo,
        logout,
        switchHousehold,
        toggleTransactionVisibility,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addBatchTransactions,
        addHousehold,
        createHouseholdAsSuperUser,
        updateHousehold,
        fetchHouseholdMembers,
        addHouseholdMember,
        updateMemberRole,
        removeHouseholdMember,
        addMacroCategory,
        updateMacroCategory,
        reorderMacroCategories,
        saveUserViewPreferences,
        deleteMacroCategory,
        batchAddMacroCategories,
        addCategory,
        updateCategory,
        deleteCategory,
        batchAddCategories,
        addBusinessMapping,
        updateBusinessMapping,
        deleteBusinessMapping,
        batchAddBusinessMappings,
        addCardMapping,
        updateCardMapping,
        deleteCardMapping,
        batchAddCardMappings,
        seedDefaultHouseholdData,
        showHiddenNotice,
        setShowHiddenNotice,
        investments,
        addInvestmentAsset,
        updateInvestmentAsset,
        deleteInvestmentAsset,
        addInvestmentTranche,
        updateInvestmentTranche,
        deleteInvestmentTranche,
        saveInvestments,
        saveYearlyBudgetPlan,
        saveBudgets,
        clearDemoData,
        restoreDemoData,
        isDemoDataCleared,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
