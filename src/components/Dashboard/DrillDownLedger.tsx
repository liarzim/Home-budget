import React, { useState, useEffect } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Lock,
  ShoppingBag,
  Briefcase,
  Gift,
  CreditCard,
  Edit3,
  EyeOff,
  Sparkles,
  TrendingDown,
  TrendingUp,
  AlertCircle,
  Wallet,
  PiggyBank,
  DollarSign,
  Layers,
  FolderTree,
  Tag,
  GripVertical,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { MacroGroup, CategoryDrillDown, Transaction, Category } from '../../lib/types';
import { EditTransactionModal } from './EditTransactionModal';
import { formatDate } from '../../lib/i18n';

interface DrillDownLedgerProps {
  macroGroups: MacroGroup[];
  categories: Category[];
  currencySymbol: string;
  isDemoMode: boolean;
  onToggleHideTransaction: (txId: string) => void;
  onTransactionUpdated: (updatedTx: Transaction) => void;
}

export const DrillDownLedger: React.FC<DrillDownLedgerProps> = ({
  macroGroups,
  categories,
  currencySymbol,
  isDemoMode,
  onToggleHideTransaction,
  onTransactionUpdated,
}) => {
  const { user, activeHousehold, language, showHiddenNotice, canEditRecords, canDeleteRecords, reorderMacroCategories, saveUserViewPreferences } = useAuth();

  const scopeKey = `drilldown_${activeHousehold?.id || 'default'}`;
  const viewPrefsKey = `hb_drilldown_view_${user?.id || (isDemoMode ? 'demo' : 'anon')}_${activeHousehold?.id || 'default'}`;

  const loadViewPrefs = () => {
    const dbPrefs = user?.view_preferences?.[scopeKey];
    if (dbPrefs && typeof dbPrefs === 'object') return dbPrefs;
    try {
      if (typeof window === 'undefined') return null;
      const raw = localStorage.getItem(viewPrefsKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  // Filter state: All, Incomes only, or Expenses only
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>(() => {
    const prefs = loadViewPrefs();
    return prefs?.typeFilter === 'income' || prefs?.typeFilter === 'expense' ? prefs.typeFilter : 'all';
  });

  // Reordering & hover state (Drag & Drop + Arrow buttons)
  const [draggedMacroId, setDraggedMacroId] = useState<string | null>(null);
  const [dragOverMacroId, setDragOverMacroId] = useState<string | null>(null);
  const [hoveredMacroId, setHoveredMacroId] = useState<string | null>(null);
  const [hoveredArrowKey, setHoveredArrowKey] = useState<string | null>(null);
  const [savedOrderIds, setSavedOrderIds] = useState<string[] | null>(() => {
    const prefs = loadViewPrefs();
    return Array.isArray(prefs?.macroOrderIds) ? prefs.macroOrderIds : null;
  });
  const [optimisticOrderIds, setOptimisticOrderIds] = useState<string[] | null>(null);

  useEffect(() => {
    setOptimisticOrderIds(null);
  }, [macroGroups]);

  // State for expanded Level 1 (Macro Groups) - collapsed by default unless user saved state
  const [expandedMacroIds, setExpandedMacroIds] = useState<Record<string, boolean>>(() => {
    const prefs = loadViewPrefs();
    return prefs?.expandedMacroIds && typeof prefs.expandedMacroIds === 'object' ? prefs.expandedMacroIds : {};
  });

  // State for expanded Level 2 (Categories)
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Record<string, boolean>>(() => {
    const prefs = loadViewPrefs();
    return prefs?.expandedCategoryIds && typeof prefs.expandedCategoryIds === 'object' ? prefs.expandedCategoryIds : {};
  });

  // Reload saved preferences when switching user/household or when DB profile loads
  useEffect(() => {
    const prefs = loadViewPrefs();
    setTypeFilter(prefs?.typeFilter === 'income' || prefs?.typeFilter === 'expense' ? prefs.typeFilter : 'all');
    setExpandedMacroIds(prefs?.expandedMacroIds && typeof prefs.expandedMacroIds === 'object' ? prefs.expandedMacroIds : {});
    setExpandedCategoryIds(prefs?.expandedCategoryIds && typeof prefs.expandedCategoryIds === 'object' ? prefs.expandedCategoryIds : {});
    setSavedOrderIds(Array.isArray(prefs?.macroOrderIds) ? prefs.macroOrderIds : null);
  }, [viewPrefsKey, user?.view_preferences]);

  // Editing transaction state for Level 3 modal
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  const persistViewPrefs = (overrides: Partial<{
    typeFilter: 'all' | 'income' | 'expense';
    expandedMacroIds: Record<string, boolean>;
    expandedCategoryIds: Record<string, boolean>;
    macroOrderIds: string[] | null;
  }>) => {
    const nextPrefs = {
      typeFilter: overrides.typeFilter ?? typeFilter,
      expandedMacroIds: overrides.expandedMacroIds ?? expandedMacroIds,
      expandedCategoryIds: overrides.expandedCategoryIds ?? expandedCategoryIds,
      macroOrderIds: overrides.macroOrderIds !== undefined ? overrides.macroOrderIds : savedOrderIds,
    };
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(viewPrefsKey, JSON.stringify(nextPrefs));
      }
    } catch {
      // ignore storage quota errors
    }
    saveUserViewPreferences(scopeKey, nextPrefs);
  };

  const toggleMacro = (id: string) => {
    const nextExpanded = {
      ...expandedMacroIds,
      [id]: !(expandedMacroIds[id] ?? false),
    };
    setExpandedMacroIds(nextExpanded);
    persistViewPrefs({ expandedMacroIds: nextExpanded });
  };

  const toggleCategory = (id: string) => {
    const nextExpanded = {
      ...expandedCategoryIds,
      [id]: !expandedCategoryIds[id],
    };
    setExpandedCategoryIds(nextExpanded);
    persistViewPrefs({ expandedCategoryIds: nextExpanded });
  };

  const handleTypeFilterChange = (nextFilter: 'all' | 'income' | 'expense') => {
    setTypeFilter(nextFilter);
    persistViewPrefs({ typeFilter: nextFilter });
  };

  // Helper for macro group names in Hebrew
  const formatMacroName = (group: MacroGroup) => {
    if (language === 'he') {
      if (group.hebrewName) return group.hebrewName;
      if (group.id === 'fixed_expenses') return 'הוצאות קבועות (דיור, רכב, ביטוח)';
      if (group.id === 'variable_expenses') return 'הוצאות משתנות (מזון, בילויים, קניות)';
      if (group.id === 'income_salary') return 'משכורות והכנסות עיקריות';
      if (group.id === 'income_other') return 'קצבאות, מענקים והכנסות נוספות';
    }
    return group.name;
  };

  // Helper for macro group icons
  const getMacroIcon = (iconName: string, color: string) => {
    switch (iconName) {
      case 'Lock':
        return <Lock size={18} color={color} />;
      case 'ShoppingBag':
        return <ShoppingBag size={18} color={color} />;
      case 'Briefcase':
        return <Briefcase size={18} color={color} />;
      case 'Gift':
        return <Gift size={18} color={color} />;
      case 'Calendar':
        return <Sparkles size={18} color={color} />;
      case 'Wallet':
        return <Wallet size={18} color={color} />;
      case 'PiggyBank':
        return <PiggyBank size={18} color={color} />;
      case 'DollarSign':
        return <DollarSign size={18} color={color} />;
      case 'TrendingUp':
        return <TrendingUp size={18} color={color} />;
      case 'Layers':
        return <Layers size={18} color={color} />;
      case 'FolderTree':
        return <FolderTree size={18} color={color} />;
      case 'Tag':
        return <Tag size={18} color={color} />;
      default:
        return <ShoppingBag size={18} color={color} />;
    }
  };

  const activeOrderIds = optimisticOrderIds || savedOrderIds;
  const orderedMacroGroups = activeOrderIds
    ? [...macroGroups].sort((a, b) => {
        const idxA = activeOrderIds.indexOf(a.id);
        const idxB = activeOrderIds.indexOf(b.id);
        return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
      })
    : macroGroups;

  const incomeCount = orderedMacroGroups.filter((g) => g.type === 'income').length;
  const expenseCount = orderedMacroGroups.filter((g) => g.type === 'expense').length;
  const displayedGroups = orderedMacroGroups.filter((g) => typeFilter === 'all' || g.type === typeFilter);

  const commitDisplayedOrder = (newDisplayedIds: string[]) => {
    const displayedSet = new Set(newDisplayedIds);
    let ptr = 0;
    const fullOrderedIds = orderedMacroGroups.map((g) =>
      displayedSet.has(g.id) ? newDisplayedIds[ptr++] : g.id
    );
    setOptimisticOrderIds(fullOrderedIds);
    setSavedOrderIds(fullOrderedIds);
    persistViewPrefs({ macroOrderIds: fullOrderedIds });
    reorderMacroCategories(fullOrderedIds);
  };

  const handleMoveMacro = (macroId: string, direction: -1 | 1) => {
    const currentIds = displayedGroups.map((g) => g.id);
    const idx = currentIds.indexOf(macroId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentIds.length) return;
    const nextIds = [...currentIds];
    [nextIds[idx], nextIds[targetIdx]] = [nextIds[targetIdx], nextIds[idx]];
    commitDisplayedOrder(nextIds);
  };

  const handleMacroDrop = (targetMacroId: string) => {
    if (!draggedMacroId || draggedMacroId === targetMacroId) {
      setDraggedMacroId(null);
      setDragOverMacroId(null);
      return;
    }
    const currentIds = displayedGroups.map((g) => g.id);
    const fromIdx = currentIds.indexOf(draggedMacroId);
    const toIdx = currentIds.indexOf(targetMacroId);
    if (fromIdx !== -1 && toIdx !== -1) {
      const nextIds = [...currentIds];
      const [moved] = nextIds.splice(fromIdx, 1);
      nextIds.splice(toIdx, 0, moved);
      commitDisplayedOrder(nextIds);
    }
    setDraggedMacroId(null);
    setDragOverMacroId(null);
  };

  return (
    <div style={styles.container}>
      <div style={styles.sectionHeader}>
        <div>
          <h3 style={styles.sectionTitle}>
            {language === 'he' ? 'פילוח הכנסות והוצאות אינטראקטיבי' : 'Interactive Financial Drill-Down'}
          </h3>
          <p style={styles.sectionSubtitle}>
            {language === 'he'
              ? 'רמה 1: קבוצות מקרו ◄ רמה 2: קטגוריות ותקציב ◄ רמה 3: תנועות פרטניות'
              : 'Level 1: Macro Buckets → Level 2: Category Budgets → Level 3: Individual Transactions'}
          </p>
        </div>

        {/* Filter Pills: All / Incomes / Expenses */}
        <div style={styles.filterPillsWrap}>
          <button
            style={{
              ...styles.filterPill,
              ...(typeFilter === 'all' ? styles.filterPillActive : {}),
            }}
            onClick={() => handleTypeFilterChange('all')}
          >
            {language === 'he' ? `הכל (${macroGroups.length})` : `All (${macroGroups.length})`}
          </button>
          <button
            style={{
              ...styles.filterPill,
              ...(typeFilter === 'income' ? styles.filterPillActiveIncome : {}),
            }}
            onClick={() => handleTypeFilterChange('income')}
          >
            {language === 'he' ? `הכנסות (${incomeCount})` : `Incomes (${incomeCount})`}
          </button>
          <button
            style={{
              ...styles.filterPill,
              ...(typeFilter === 'expense' ? styles.filterPillActiveExpense : {}),
            }}
            onClick={() => handleTypeFilterChange('expense')}
          >
            {language === 'he' ? `הוצאות (${expenseCount})` : `Expenses (${expenseCount})`}
          </button>
        </div>
      </div>

      <div style={styles.macroList}>
        {displayedGroups.length === 0 ? (
          <div style={styles.emptyMacroNotice}>
            {language === 'he'
              ? 'לא נמצאו קבוצות התואמות לסינון הנבחר.'
              : 'No macro groups found matching the selected filter.'}
          </div>
        ) : (
          displayedGroups.map((group, groupIdx) => {
          const isExpanded = expandedMacroIds[group.id] ?? false;
          const isExpense = group.type === 'expense';
          const iconColor = group.color || (isExpense ? 'var(--primary)' : 'var(--success)');
          const isDragging = draggedMacroId === group.id;
          const isDragOver = dragOverMacroId === group.id && draggedMacroId !== group.id;
          const isHovered = hoveredMacroId === group.id && !isDragging && !isDragOver;
          const upKey = `${group.id}-up`;
          const downKey = `${group.id}-down`;

          return (
            <div
              key={group.id}
              draggable={canEditRecords}
              onMouseEnter={() => setHoveredMacroId(group.id)}
              onMouseLeave={() => setHoveredMacroId((prev) => (prev === group.id ? null : prev))}
              onDragStart={(e) => {
                if (!canEditRecords) return;
                setDraggedMacroId(group.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', group.id);
              }}
              onDragOver={(e) => {
                if (!canEditRecords || !draggedMacroId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverMacroId !== group.id) {
                  setDragOverMacroId(group.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverMacroId === group.id) {
                  setDragOverMacroId(null);
                }
              }}
              onDrop={(e) => {
                if (!canEditRecords) return;
                e.preventDefault();
                handleMacroDrop(group.id);
              }}
              onDragEnd={() => {
                setDraggedMacroId(null);
                setDragOverMacroId(null);
              }}
              style={{
                ...styles.macroCard,
                borderInlineStart: `4px solid ${iconColor}`,
                ...(isHovered ? styles.macroCardHover : {}),
                ...(isDragging ? styles.macroCardDragging : {}),
                ...(isDragOver ? styles.macroCardDragOver : {}),
              }}
              className="animate-fade-in"
            >
              {/* =======================================================
                  LEVEL 1: MACRO GROUP HEADER
                  ======================================================= */}
              <div
                style={{
                  ...styles.macroHeader,
                  backgroundColor: isDragOver
                    ? 'rgba(79, 70, 229, 0.04)'
                    : isExpanded
                    ? 'var(--bg-surface-subtle)'
                    : 'var(--bg-surface)',
                }}
                onClick={() => toggleMacro(group.id)}
              >
                <div style={styles.macroLeft}>
                  {canEditRecords && (
                    <div
                      style={styles.reorderCapsule}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        style={styles.dragHandle}
                        title={language === 'he' ? 'גרור לשינוי סדר' : 'Drag to reorder'}
                      >
                        <GripVertical size={15} />
                      </span>
                      <span style={styles.capsuleDivider} />
                      <button
                        type="button"
                        style={{
                          ...styles.capsuleArrowBtn,
                          ...(hoveredArrowKey === upKey && groupIdx !== 0 ? styles.capsuleArrowBtnHover : {}),
                          ...(groupIdx === 0 ? styles.arrowBtnDisabled : {}),
                        }}
                        disabled={groupIdx === 0}
                        onMouseEnter={() => setHoveredArrowKey(upKey)}
                        onMouseLeave={() => setHoveredArrowKey(null)}
                        onClick={() => handleMoveMacro(group.id, -1)}
                        title={language === 'he' ? 'הזז למעלה' : 'Move up'}
                        aria-label={language === 'he' ? 'הזז למעלה' : 'Move up'}
                      >
                        <ChevronUp size={15} />
                      </button>
                      <button
                        type="button"
                        style={{
                          ...styles.capsuleArrowBtn,
                          ...(hoveredArrowKey === downKey && groupIdx !== displayedGroups.length - 1
                            ? styles.capsuleArrowBtnHover
                            : {}),
                          ...(groupIdx === displayedGroups.length - 1 ? styles.arrowBtnDisabled : {}),
                        }}
                        disabled={groupIdx === displayedGroups.length - 1}
                        onMouseEnter={() => setHoveredArrowKey(downKey)}
                        onMouseLeave={() => setHoveredArrowKey(null)}
                        onClick={() => handleMoveMacro(group.id, 1)}
                        title={language === 'he' ? 'הזז למטה' : 'Move down'}
                        aria-label={language === 'he' ? 'הזז למטה' : 'Move down'}
                      >
                        <ChevronDown size={15} />
                      </button>
                    </div>
                  )}

                  <button style={styles.chevronBtn}>
                    {isExpanded ? (
                      <ChevronDown size={18} color="var(--text-secondary)" />
                    ) : (
                      <ChevronRight size={18} color="var(--text-secondary)" />
                    )}
                  </button>

                  <div
                    style={{
                      ...styles.macroIconWrap,
                      backgroundColor: `${iconColor}14`,
                      border: `1px solid ${iconColor}2A`,
                    }}
                  >
                    {getMacroIcon(group.icon, iconColor)}
                  </div>

                  <div>
                    <div style={styles.macroNameRow}>
                      <span style={styles.macroTitle}>{formatMacroName(group)}</span>
                    </div>
                    <div style={styles.macroSub}>
                      {language === 'he'
                        ? `${group.categories.length} קטגוריות • ${group.categories.reduce((s, c) => s + c.transactions.length, 0)} תנועות פעילות`
                        : `${group.categories.length} Categories • ${group.categories.reduce((s, c) => s + c.transactions.length, 0)} Active Transactions`}
                    </div>
                  </div>
                </div>

                <div style={styles.macroRight}>
                  <div style={styles.macroAmountLabel}>
                    {language === 'he'
                      ? (isExpense ? 'סה"כ הוצאות בקבוצה' : 'סה"כ הכנסות בקבוצה')
                      : `Total ${isExpense ? 'Spent' : 'Received'}`}
                  </div>
                  <div
                    style={{
                      ...styles.macroAmountValue,
                      color: isExpense ? 'var(--text-primary)' : 'var(--success-text)',
                    }}
                  >
                    {isExpense ? '-' : '+'} {currencySymbol}{' '}
                    {group.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  {group.totalBudget > 0 && (
                    <div style={styles.macroBudgetSub}>
                      Budget Target: {currencySymbol} {group.totalBudget.toLocaleString('en-US')}
                    </div>
                  )}
                </div>
              </div>

              {/* =======================================================
                  LEVEL 2: CATEGORIES LIST
                  ======================================================= */}
              {isExpanded && (
                <div style={styles.categoriesContainer}>
                  {group.categories.length === 0 ? (
                    <div style={styles.emptyCategories}>No transactions in this bucket for this month.</div>
                  ) : (
                    group.categories.map((drill) => {
                      const isCatExpanded = Boolean(expandedCategoryIds[drill.category.id]);
                      const isOverBudget =
                        drill.budgetAmount > 0 && drill.actualAmount > drill.budgetAmount;
                      const progressPct = Math.min(100, Math.round(drill.percentageOfBudget));

                      return (
                        <div key={drill.category.id} style={styles.categoryItem}>
                          {/* Category Header Row */}
                          <div
                            style={{
                              ...styles.categoryHeader,
                              ...(isCatExpanded ? styles.categoryHeaderExpanded : {}),
                            }}
                            onClick={() => toggleCategory(drill.category.id)}
                          >
                            <div style={styles.categoryLeft}>
                              <button style={styles.catChevronBtn}>
                                {isCatExpanded ? (
                                  <ChevronDown size={15} color="var(--text-secondary)" />
                                ) : (
                                  <ChevronRight size={15} color="var(--text-secondary)" />
                                )}
                              </button>

                              <div
                                style={{
                                  ...styles.catColorDot,
                                  backgroundColor: drill.category.color || 'var(--primary)',
                                }}
                              />

                              <div>
                                <span style={styles.categoryName}>{drill.category.name}</span>
                                <span style={styles.txCountBadge}>
                                  {drill.transactions.length} txs
                                </span>
                              </div>
                            </div>

                            {/* Budget Progress Bar for expenses */}
                            {drill.budgetAmount > 0 && (
                              <div style={styles.budgetProgressWrap}>
                                <div style={styles.progressTrack}>
                                  <div
                                    style={{
                                      ...styles.progressFill,
                                      width: `${progressPct}%`,
                                      backgroundColor: isOverBudget
                                        ? 'var(--danger)'
                                        : drill.category.color || 'var(--primary)',
                                    }}
                                  />
                                </div>
                                <span
                                  style={{
                                    ...styles.budgetVarianceText,
                                    color: isOverBudget ? 'var(--danger)' : 'var(--text-muted)',
                                  }}
                                >
                                  {progressPct}% of {currencySymbol}{drill.budgetAmount.toLocaleString()}
                                </span>
                              </div>
                            )}

                            {/* Category Spent Amount */}
                            <div style={styles.categoryAmountWrap}>
                              <span
                                style={{
                                  ...styles.categoryAmount,
                                  color: isExpense ? 'var(--text-primary)' : 'var(--success-text)',
                                }}
                              >
                                {isExpense ? '-' : '+'} {currencySymbol}{' '}
                                {drill.actualAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>

                          {/* =======================================================
                              LEVEL 3: INDIVIDUAL TRANSACTIONS
                              ======================================================= */}
                          {isCatExpanded && (
                            <div style={styles.transactionsContainer} className="animate-fade-in">
                              {drill.transactions.length === 0 ? (
                                <div style={styles.noTxsNote}>No transactions recorded for this category.</div>
                              ) : (
                                drill.transactions.map((tx) => (
                                  <div key={tx.id} style={styles.transactionRow}>
                                    <div style={styles.txDate}>{formatDate(tx.date)}</div>

                                    <div style={styles.txPayeeWrap}>
                                      <div style={styles.txPayee}>{tx.payee_name}</div>
                                      {tx.notes && <div style={styles.txNotes}>{tx.notes}</div>}
                                    </div>

                                    <div style={styles.txMethod} className="desktop-only">
                                      <CreditCard size={13} color="var(--text-muted)" />
                                      <span>
                                        {tx.card_last_digits ? `*${tx.card_last_digits}` : tx.payment_method}
                                      </span>
                                    </div>

                                    <div
                                      style={{
                                        ...styles.txAmount,
                                        color: isExpense ? 'var(--text-primary)' : 'var(--success-text)',
                                      }}
                                    >
                                      {isExpense ? '-' : '+'} {currencySymbol}{' '}
                                      {Number(tx.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                    </div>

                                    {/* Action Buttons: Edit & Hide */}
                                    <div style={styles.txActions}>
                                      {canEditRecords && (
                                        <button
                                          style={styles.actionBtn}
                                          title={language === 'he' ? 'ערוך פרטי תנועה' : 'Edit transaction details'}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingTransaction(tx);
                                          }}
                                        >
                                          <Edit3 size={13} color="var(--primary)" />
                                        </button>
                                      )}
                                      {showHiddenNotice && canDeleteRecords && (
                                        <button
                                          style={{ ...styles.actionBtn, ...styles.actionBtnDanger }}
                                          title={
                                            tx.is_hidden
                                              ? (language === 'he' ? 'בטל הסתרת תנועה' : 'Unhide transaction')
                                              : (language === 'he' ? 'הסתר תנועה (מחיקה רכה)' : 'Hide transaction')
                                          }
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onToggleHideTransaction(tx.id);
                                          }}
                                        >
                                          <EyeOff size={13} color="var(--danger)" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
      </div>

      {/* Edit Transaction Modal */}
      {editingTransaction && (
        <EditTransactionModal
          transaction={editingTransaction}
          categories={categories}
          currencySymbol={currencySymbol}
          isDemoMode={isDemoMode}
          onClose={() => setEditingTransaction(null)}
          onSave={onTransactionUpdated}
          onHide={onToggleHideTransaction}
        />
      )}
    </div>
  );
};

const styles: { [key: string]: React.CSSProperties } = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px',
    marginBottom: '4px',
  },
  filterPillsWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    backgroundColor: 'var(--bg-surface-subtle)',
    padding: '4px',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-main)',
  },
  filterPill: {
    padding: '5px 12px',
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    backgroundColor: 'transparent',
    color: 'var(--text-secondary)',
    fontSize: '0.8125rem',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  filterPillActive: {
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
    boxShadow: 'var(--shadow-sm)',
  },
  filterPillActiveIncome: {
    backgroundColor: 'var(--success)',
    color: '#FFFFFF',
    boxShadow: 'var(--shadow-sm)',
  },
  filterPillActiveExpense: {
    backgroundColor: 'var(--primary)',
    color: '#FFFFFF',
    boxShadow: 'var(--shadow-sm)',
  },
  emptyMacroNotice: {
    textAlign: 'center',
    padding: '36px 20px',
    color: 'var(--text-muted)',
    fontSize: '0.875rem',
    backgroundColor: 'var(--bg-surface)',
    borderRadius: 'var(--radius-lg)',
    border: '1px dashed var(--border-main)',
  },
  sectionTitle: {
    fontSize: '1.125rem',
    fontWeight: '800',
    color: 'var(--text-primary)',
    letterSpacing: '-0.02em',
  },
  sectionSubtitle: {
    fontSize: '0.8125rem',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  macroList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  macroCard: {
    backgroundColor: 'var(--bg-surface)',
    borderRadius: '14px',
    border: '1px solid var(--border-main)',
    boxShadow: 'var(--shadow-sm)',
    overflow: 'hidden',
    transition: 'transform 0.18s ease, opacity 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease',
  },
  macroCardHover: {
    transform: 'translateY(-1px)',
    boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.10)',
  },
  macroCardDragging: {
    opacity: 0.48,
    transform: 'scale(0.99)',
  },
  macroCardDragOver: {
    borderColor: 'var(--primary)',
    boxShadow: '0 10px 26px -6px rgba(79, 70, 229, 0.25)',
  },
  reorderCapsule: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2px',
    padding: '3px 6px',
    borderRadius: '999px',
    backgroundColor: 'var(--bg-surface-subtle)',
    border: '1px solid var(--border-subtle)',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  },
  dragHandle: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--text-muted)',
    cursor: 'grab',
    padding: '3px 2px',
    borderRadius: '999px',
  },
  capsuleDivider: {
    width: '1px',
    height: '14px',
    backgroundColor: 'var(--border-main)',
    margin: '0 2px',
  },
  capsuleArrowBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    border: 'none',
    backgroundColor: 'transparent',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    padding: 0,
    transition: 'background-color 0.15s ease, color 0.15s ease, transform 0.15s ease',
  },
  capsuleArrowBtnHover: {
    backgroundColor: 'rgba(79, 70, 229, 0.12)',
    color: 'var(--primary)',
    transform: 'scale(1.08)',
  },
  arrowBtnDisabled: {
    opacity: 0.28,
    cursor: 'not-allowed',
  },
  macroHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    cursor: 'pointer',
    userSelect: 'none',
    transition: 'background-color 0.15s ease',
  },
  macroLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  chevronBtn: {
    background: 'none',
    border: 'none',
    padding: '2px',
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
  },
  macroIconWrap: {
    width: '38px',
    height: '38px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroNameRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexWrap: 'wrap',
  },
  macroTitle: {
    fontSize: '0.9375rem',
    fontWeight: '700',
    color: 'var(--text-primary)',
  },
  macroHebrew: {
    fontSize: '0.8125rem',
    color: 'var(--text-muted)',
    fontWeight: '500',
  },
  macroSub: {
    fontSize: '0.75rem',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  macroRight: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  },
  macroAmountLabel: {
    fontSize: '0.6875rem',
    fontWeight: '600',
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
  },
  macroAmountValue: {
    fontSize: '1.0625rem',
    fontWeight: '800',
  },
  macroBudgetSub: {
    fontSize: '0.6875rem',
    color: 'var(--text-muted)',
    marginTop: '1px',
  },
  categoriesContainer: {
    borderTop: '1px solid var(--border-subtle)',
    backgroundColor: 'var(--bg-surface)',
  },
  emptyCategories: {
    padding: '16px 20px',
    fontSize: '0.8125rem',
    color: 'var(--text-muted)',
    fontStyle: 'italic',
  },
  categoryItem: {
    borderBottom: '1px solid var(--border-subtle)',
  },
  categoryHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 20px 12px 36px',
    cursor: 'pointer',
    transition: 'background-color 0.15s ease',
    backgroundColor: 'var(--bg-surface)',
    flexWrap: 'wrap',
    gap: '12px',
  },
  categoryHeaderExpanded: {
    backgroundColor: 'var(--bg-surface-subtle)',
  },
  categoryLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    minWidth: '220px',
  },
  catChevronBtn: {
    background: 'none',
    border: 'none',
    padding: '2px',
    display: 'flex',
    alignItems: 'center',
    cursor: 'pointer',
  },
  catColorDot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
  },
  categoryName: {
    fontSize: '0.875rem',
    fontWeight: '600',
    color: 'var(--text-primary)',
  },
  txCountBadge: {
    marginLeft: '6px',
    padding: '1px 6px',
    borderRadius: '10px',
    backgroundColor: 'var(--bg-surface-subtle)',
    border: '1px solid var(--border-main)',
    fontSize: '0.6875rem',
    color: 'var(--text-muted)',
  },
  budgetProgressWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    width: '140px',
  },
  progressTrack: {
    height: '6px',
    backgroundColor: 'var(--bg-surface-subtle)',
    borderRadius: '3px',
    overflow: 'hidden',
    border: '1px solid var(--border-subtle)',
  },
  progressFill: {
    height: '100%',
    borderRadius: '3px',
  },
  budgetVarianceText: {
    fontSize: '0.6875rem',
    textAlign: 'right',
  },
  categoryAmountWrap: {
    textAlign: 'right',
  },
  categoryAmount: {
    fontSize: '0.875rem',
    fontWeight: '700',
  },
  transactionsContainer: {
    backgroundColor: 'var(--bg-surface-subtle)',
    padding: '10px 14px',
    paddingInlineStart: '32px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    borderTop: '1px solid var(--border-subtle)',
  },
  noTxsNote: {
    fontSize: '0.75rem',
    color: 'var(--text-muted)',
    padding: '8px 0',
  },
  transactionRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    backgroundColor: 'var(--bg-surface)',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-main)',
    fontSize: '0.8125rem',
    gap: '12px',
    boxSizing: 'border-box',
    width: '100%',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
  },
  txDate: {
    minWidth: '78px',
    color: 'var(--text-secondary)',
    fontSize: '0.75rem',
    flexShrink: 0,
  },
  txPayeeWrap: {
    flex: 1,
    minWidth: '120px',
    overflow: 'hidden',
  },
  txPayee: {
    fontWeight: '600',
    color: 'var(--text-primary)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  txNotes: {
    fontSize: '0.6875rem',
    color: 'var(--text-muted)',
  },
  txMethod: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    fontSize: '0.75rem',
    color: 'var(--text-secondary)',
    flexShrink: 0,
  },
  txAmount: {
    fontWeight: '700',
    minWidth: '95px',
    textAlign: 'right',
    flexShrink: 0,
  },
  txActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
    paddingInlineStart: '4px',
  },
  actionBtn: {
    width: '28px',
    height: '28px',
    borderRadius: '6px',
    backgroundColor: 'var(--primary-light)',
    border: '1px solid var(--border-main)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  actionBtnDanger: {
    backgroundColor: 'var(--danger-light)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
};
