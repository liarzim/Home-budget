import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import {
  ParsedFile,
  ParsedSheet,
  ColumnMapping,
  TransformedImportRow,
  BusinessMapping,
  Category,
  TransactionType,
} from './types';

/**
 * Parses an Excel (.xlsx, .xls) or CSV file 100% locally in the browser memory.
 * No data or files are transmitted to any server.
 */
export async function parseFileInBrowser(file: File): Promise<ParsedFile> {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';

  if (extension === 'csv') {
    return parseCsvFile(file);
  } else if (extension === 'xlsx' || extension === 'xls') {
    return parseExcelFile(file, extension);
  } else {
    throw new Error(`Unsupported file format (.${extension}). Please upload .xlsx, .xls, or .csv`);
  }
}

/**
 * Parses CSV files with PapaParse
 */
async function parseCsvFile(file: File): Promise<ParsedFile> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      skipEmptyLines: 'greedy',
      encoding: 'UTF-8',
      complete: (results) => {
        try {
          const rawGrid = results.data as any[][];
          if (!rawGrid || rawGrid.length === 0) {
            throw new Error('CSV file is empty');
          }

          const sheet = buildSheetFromGrid('Sheet 1', rawGrid, 0);

          resolve({
            fileName: file.name,
            fileSize: file.size,
            fileType: 'csv',
            sheets: [sheet],
            activeSheetName: sheet.name,
          });
        } catch (err) {
          reject(err);
        }
      },
      error: (error) => {
        reject(new Error(`CSV parsing error: ${error.message}`));
      },
    });
  });
}

/**
 * Parses Excel (.xlsx, .xls) workbooks with SheetJS
 */
async function parseExcelFile(file: File, fileType: 'xlsx' | 'xls'): Promise<ParsedFile> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, {
    type: 'array',
    cellDates: true,
    cellNF: true,
    cellText: true,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Excel workbook contains no sheets');
  }

  const sheets: ParsedSheet[] = [];
  let firstVisibleSheetName: string | null = null;

  for (let sIdx = 0; sIdx < workbook.SheetNames.length; sIdx++) {
    const sheetName = workbook.SheetNames[sIdx];
    const worksheet = workbook.Sheets[sheetName];
    const isHidden = Boolean(workbook.Workbook?.Sheets?.[sIdx]?.Hidden);
    // Convert worksheet to 2D array matrix (keep blankrows: true so raw & formatted grids stay aligned)
    const fullRawGrid: any[][] = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: true,
    });
    const fullFormattedGrid: string[][] = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: true,
    });

    const rawGrid: any[][] = [];
    const formattedGrid: string[][] = [];
    for (let r = 0; r < fullRawGrid.length; r++) {
      const rowArr = fullRawGrid[r];
      const hasValues = Array.isArray(rowArr) && rowArr.some((val) => val !== '' && val !== null && val !== undefined);
      if (hasValues) {
        rawGrid.push(rowArr);
        formattedGrid.push((fullFormattedGrid[r] || []).map((v) => String(v ?? '')));
      }
    }

    if (rawGrid.length > 0) {
      // Auto-detect header row (skips initial empty or title rows)
      const detectedHeaderIndex = detectHeaderRowIndex(rawGrid);
      const sheet = buildSheetFromGrid(sheetName, rawGrid, detectedHeaderIndex, formattedGrid);
      sheets.push(sheet);
      if (!isHidden && !firstVisibleSheetName) {
        firstVisibleSheetName = sheetName;
      }
    }
  }

  if (sheets.length === 0) {
    throw new Error('No readable data found in the Excel workbook');
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    fileType,
    sheets,
    activeSheetName: firstVisibleSheetName || sheets[0].name,
  };
}

/**
 * Constructs a ParsedSheet from a raw 2D grid matrix given a header row index
 */
export function buildSheetFromGrid(
  sheetName: string,
  rawGrid: any[][],
  headerRowIndex: number = 0,
  formattedGrid?: string[][]
): ParsedSheet {
  if (!rawGrid || rawGrid.length <= headerRowIndex) {
    return {
      name: sheetName,
      headers: [],
      rows: [],
      rawGrid: rawGrid || [],
      headerRowIndex,
      formattedRows: [],
      formattedGrid,
    };
  }

  const rawHeaders = rawGrid[headerRowIndex] || [];
  const dataGrid = rawGrid.slice(headerRowIndex + 1);
  const formattedDataGrid = formattedGrid ? formattedGrid.slice(headerRowIndex + 1) : undefined;

  // Determine which column indices actually have a header or at least one non-empty data cell
  const maxColCount = Math.max(
    rawHeaders.length,
    ...dataGrid.map((r) => (Array.isArray(r) ? r.length : 0))
  );
  const activeColIndices: number[] = [];
  for (let colIdx = 0; colIdx < maxColCount; colIdx++) {
    const hasHeader = String(rawHeaders[colIdx] ?? '').trim() !== '';
    const hasData = dataGrid.some(
      (r) => Array.isArray(r) && r[colIdx] !== '' && r[colIdx] !== null && r[colIdx] !== undefined
    );
    if (hasHeader || hasData) {
      activeColIndices.push(colIdx);
    }
  }

  const headerCounts: Record<string, number> = {};

  // Clean & deduplicate header names for active columns only
  const headers = activeColIndices.map((colIdx) => {
    let clean = String(rawHeaders[colIdx] ?? '').trim();
    if (!clean) clean = `Column_${colIdx + 1}`;
    if (headerCounts[clean]) {
      headerCounts[clean]++;
      clean = `${clean}_${headerCounts[clean]}`;
    } else {
      headerCounts[clean] = 1;
    }
    return clean;
  });

  const rows: Record<string, any>[] = [];
  const formattedRows: Record<string, string>[] = [];

  for (let rIdx = 0; rIdx < dataGrid.length; rIdx++) {
    const rowArr = dataGrid[rIdx];
    // Skip empty lines
    const hasValues = rowArr.some((val) => val !== '' && val !== null && val !== undefined);
    if (!hasValues) continue;

    const rowObj: Record<string, any> = {};
    const fmtRowObj: Record<string, string> = {};
    const fmtArr = formattedDataGrid?.[rIdx];
    headers.forEach((header, idx) => {
      const colIndex = activeColIndices[idx];
      rowObj[header] = rowArr[colIndex] ?? '';
      fmtRowObj[header] = fmtArr ? String(fmtArr[colIndex] ?? '') : String(rowArr[colIndex] ?? '');
    });
    rows.push(rowObj);
    formattedRows.push(fmtRowObj);
  }

  return {
    name: sheetName,
    headers,
    rows,
    rawGrid,
    headerRowIndex,
    formattedRows,
    formattedGrid,
  };
}

/**
 * Auto-detects header row index by scoring rows for header-like keywords
 */
function detectHeaderRowIndex(rawGrid: any[][]): number {
  const maxSearchRows = Math.min(10, rawGrid.length);
  let bestRowIndex = 0;
  let highestScore = -1;

  const headerKeywords = [
    'תאריך', 'date', 'עסקה', 'שם', 'בית עסק', 'תיאור', 'סכום', 'amount',
    'חובה', 'זכות', 'חיוב', 'payee', 'merchant', 'description', 'total',
    'debit', 'credit', 'category', 'כרטיס', 'card'
  ];

  for (let r = 0; r < maxSearchRows; r++) {
    const row = rawGrid[r];
    if (!Array.isArray(row)) continue;

    let score = 0;
    const nonEmptyCells = row.filter((c) => c !== '' && c !== null && c !== undefined);
    if (nonEmptyCells.length < 2) continue; // single cell title row

    for (const cell of nonEmptyCells) {
      const str = String(cell).toLowerCase();
      for (const kw of headerKeywords) {
        if (str.includes(kw)) {
          score += 2;
        }
      }
      // If text string and not purely numeric, slight boost
      if (isNaN(Number(cell))) {
        score += 0.5;
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestRowIndex = r;
    }
  }

  return bestRowIndex;
}

/**
 * Intelligent heuristic auto-mapper for Hebrew & English financial headers
 */
export function suggestInitialMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    dateColumn: '',
    billingDateColumn: '',
    defaultBillingDate: '',
    payeeColumn: '',
    amountMode: 'single',
    amountColumn: '',
    debitColumn: '',
    creditColumn: '',
    originalAmountColumn: '',
    originalCurrencyColumn: '',
    defaultOriginalCurrency: 'ILS',
    paymentMethodColumn: '',
    bulkPaymentMethod: '',
    cardDigitsColumn: '',
    categoryColumn: '',
    notesColumn: '',
    referenceColumn: '',
    dateFormat: 'auto',
    reverseAmountSign: false,
  };

  const normalize = (s: string) => String(s || '').toLowerCase().replace(/[\s_\-:"'()\r\n]/g, '');

  // Patterns for auto-detection
  const txDatePatterns = ['תאריךעסקה', 'תאריךהעסקה', 'תאריךביצוע', 'תאריךרכישה', 'מועדביצוע', 'מועדעסקה', 'transactiondate', 'txdate', 'transdate', 'purchasedate'];
  const billingDatePatterns = ['תאריךחיוב', 'תאריךהחיוב', 'חודשחיוב', 'מועדחיוב', 'תאריךערך', 'billingdate', 'postdate', 'postingdate', 'chargedate', 'valuedate', 'statementdate'];
  const generalDatePatterns = ['תאריך', 'date', 'posted', 'time'];

  const payeePatterns = ['שםביתעסק', 'שםביתיעסק', 'שםהספק', 'שםביתהעסק', 'תיאורעסקה', 'תיאור', 'ביתעסק', 'פירוט', 'מוטב', 'payee', 'merchant', 'description', 'vendor', 'name', 'details'];
  
  // Amount exclusions: a column cannot be treated as an amount if it is a date, month, method, currency, rate, or status
  const amountExclusions = ['תאריך', 'חודש', 'מועד', 'סוג', 'אופן', 'תנאי', 'מטבע', 'שער', 'הוצג'];

  const billingAmountPatterns = ['סכוםחיובבפועל', 'סכוםלחיוב', 'סכוםהחיוב', 'סכוםחיוב', 'סכוםלתשלום', 'סכוםהוצאה', 'billingamount', 'billedamount', 'chargeamount', 'amountcharged'];
  const originalAmountPatterns = ['סכוםעסקהמקור', 'סכוםבמטבעמקור', 'סכוםמקור', 'סכוםמקורי', 'originalamount', 'txamount', 'transamount', 'foreignamount'];
  const generalAmountPatterns = ['סכוםהעסקה', 'סכוםעסקה', 'סכום', 'סה"כ', 'סהכ', 'amount', 'total', 'charge', 'price', 'sum'];
  
  const currencyPatterns = ['סוגמטבעמקור', 'מטבעעסקהמקור', 'מטבעמקור', 'מטבעעסקה', 'סוגמטבעחיוב', 'מטבעחיוב', 'סוגמטבע', 'מטבע', 'currency', 'curr', 'origcurrency', 'txcurrency'];
  
  const cardNamePatterns = ['שםכרטיס', 'כרטיס', 'כרטיסאשראי', 'סוגכרטיס', 'אמצעיתשלום', 'שםחשבון', 'חשבון', 'מנפיק', 'cardname', 'card', 'paymentmethod', 'cardtype', 'accountname'];
  const cardDigitsPatterns = ['4ספרות', 'ארבעספרות', 'ספרותכרטיס', 'מספרכרטיס', 'ספרות', 'last4', 'carddigits', 'cardlast4'];
  
  const notesPatterns = ['הערותפנימיות', 'הערות', 'פרטיםנוספים', 'מידענוסף', 'פירוטנוסף', 'הערה', 'notes', 'memo', 'comment', 'remarks', 'extra'];
  const referencePatterns = ['שובר', 'מספרשובר', 'אסמכתא', 'אסמכתה', 'מספראסמכתא', 'מספראסמכתה', 'מזההעסקה', 'voucher', 'ref', 'reference', 'referencenumber'];
  const categoryPatterns = ['ענףפעילות', 'ענף', 'סוגהוצאה', 'קטגוריה', 'סיווג', 'תחום', 'category', 'industry', 'type', 'group'];

  const debitPatterns = ['חובה', 'סכוםחובה', 'debit', 'withdrawal', 'outflow'];
  const creditPatterns = ['זכות', 'סכוםזכות', 'זיכוי', 'הכנסה', 'credit', 'income', 'deposit', 'inflow'];

  // Helper to find first matching header with optional exclusions
  const findMatch = (patterns: string[], excludedPatterns: string[] = []) => {
    return headers.find((h) => {
      const norm = normalize(h);
      const hasExcluded = excludedPatterns.some((ep) => norm.includes(ep));
      if (hasExcluded) return false;
      return patterns.some((p) => norm.includes(p));
    }) || '';
  };

  // 1. Dates
  mapping.dateColumn = findMatch(txDatePatterns) || findMatch(generalDatePatterns, ['חיוב', 'ערך']);
  mapping.billingDateColumn = findMatch(billingDatePatterns);
  if (!mapping.dateColumn && mapping.billingDateColumn) {
    mapping.dateColumn = mapping.billingDateColumn;
  }

  // 2. Payee
  mapping.payeeColumn = findMatch(payeePatterns);

  // 3. Amounts & Currency
  let amountCol = findMatch(billingAmountPatterns, amountExclusions);
  let origAmountCol = findMatch(originalAmountPatterns, amountExclusions);

  if (!amountCol) {
    amountCol = findMatch(generalAmountPatterns, amountExclusions);
  }
  if (!origAmountCol && amountCol) {
    // If amountColumn is billing amount (e.g. סכום לחיוב), check if there is also סכום העסקה
    const secondaryAmount = findMatch(generalAmountPatterns, [...amountExclusions, normalize(amountCol)]);
    if (secondaryAmount) {
      origAmountCol = secondaryAmount;
    }
  }

  mapping.amountColumn = amountCol;
  mapping.originalAmountColumn = origAmountCol;
  mapping.originalCurrencyColumn = findMatch(currencyPatterns);

  // 4. Card & Account
  mapping.paymentMethodColumn = findMatch(cardNamePatterns, ['תאריך', 'סכום', 'הוצג']);
  mapping.cardDigitsColumn = findMatch(cardDigitsPatterns);

  // 5. Remarks & Metadata
  mapping.notesColumn = findMatch(notesPatterns);
  mapping.referenceColumn = findMatch(referencePatterns);
  mapping.categoryColumn = findMatch(categoryPatterns, ['כרטיס', 'עסקה']);

  // Debit/Credit columns check
  const debitMatch = findMatch(debitPatterns, amountExclusions);
  const creditMatch = findMatch(creditPatterns, amountExclusions);

  if (debitMatch && creditMatch && (!mapping.amountColumn || debitMatch !== mapping.amountColumn)) {
    mapping.debitColumn = debitMatch;
    mapping.creditColumn = creditMatch;
  }

  // Fallbacks if nothing matched
  if (!mapping.dateColumn && headers.length > 0) mapping.dateColumn = headers[0];
  if (!mapping.payeeColumn && headers.length > 1) mapping.payeeColumn = headers[1];
  if (!mapping.amountColumn && headers.length > 2) mapping.amountColumn = headers[2];

  return mapping;
}

/**
 * Parses and standardizes date strings into ISO format YYYY-MM-DD
 */
export function parseDateValue(raw: any): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  // 1. If already Date object
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().split('T')[0];
  }

  // 2. If Excel serial number (e.g. 45512)
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    try {
      const dateObj = XLSX.SSF.parse_date_code(raw);
      if (dateObj) {
        const y = String(dateObj.y).padStart(4, '0');
        const m = String(dateObj.m).padStart(2, '0');
        const d = String(dateObj.d).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    } catch {
      // fallback
    }
  }

  const str = String(raw).trim();

  // 3. Match YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // 4. Match DD/MM/YYYY or DD.MM.YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    let [, d, m, y] = dmyMatch;
    if (y.length === 2) {
      y = parseInt(y, 10) > 70 ? `19${y}` : `20${y}`;
    }
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // 5. Match MM/YYYY or YYYY-MM (e.g. billing month format "08/2026" or "2026-08")
  const ymMatch = str.match(/^(\d{1,2})[-/.](\d{4})/);
  if (ymMatch) {
    const [, m, y] = ymMatch;
    return `${y}-${m.padStart(2, '0')}-01`;
  }

  // 6. Native Date.parse fallback
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

/**
 * Standardizes monetary amounts to numbers, stripping currency symbols and punctuation
 */
export function parseAmountValue(raw: any): number | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number') {
    return isNaN(raw) ? null : raw;
  }

  if (raw instanceof Date) return null;

  let str = String(raw).trim();

  // Guard against date patterns being parsed as numbers (e.g. "02/06/2026", "2026-08-01")
  if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}/.test(str) || /^\d{1,2}[-/.]\d{4}$/.test(str)) {
    return null;
  }

  // Handle accounting negative parentheses e.g. (1,234.50) or ($ 1,234.50) -> -1234.50
  const isParenNegative = /\(.*\)/.test(str);
  str = str.replace(/[()]/g, '');

  // Remove currencies, letters, directional marks, spaces, and commas (keep digits, dot, minus, plus)
  str = str.replace(/[^\d.+-]/g, '');

  let val = parseFloat(str);
  if (isNaN(val)) return null;

  if (isParenNegative && val > 0) {
    val = -val;
  }

  return val;
}

/**
 * Detects an embedded currency symbol or ISO code from a cell value/text, returning null if none found.
 */
export function detectCurrencyFromValue(raw: any): string | null {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'number') return null;
  const str = String(raw).trim().toUpperCase();
  if (!str) return null;

  // Check explicit ISO 3-letter currency codes first (handles PLN, CHF, CAD, AUD, USD, EUR, etc.)
  const isoMatch = str.match(
    /(?:^|[^A-Z])(USD|EUR|GBP|ILS|NIS|PLN|CHF|JPY|CAD|AUD|NZD|HKD|SGD|SEK|NOK|DKK|CZK|HUF|RON|BGN|TRY|THB|INR|AED|ZAR|MXN|BRL|KRW|CNY)(?:$|[^A-Z])/
  );
  if (isoMatch) {
    return isoMatch[1] === 'NIS' ? 'ILS' : isoMatch[1];
  }

  if (str.includes('₪') || str.includes('ש"ח') || str.includes('שח') || str.includes('שקל')) return 'ILS';
  if (str.includes('$') || str.includes('דולר')) return 'USD';
  if (str.includes('€') || str.includes('אירו') || str.includes('יורו')) return 'EUR';
  if (str.includes('£') || str.includes('ליש"ט')) return 'GBP';
  if (str.includes('ZŁ') || str.includes('זלוטי')) return 'PLN';
  if (str.includes('¥')) return 'JPY';
  if (str.includes('₺')) return 'TRY';
  if (str.includes('฿')) return 'THB';
  if (str.includes('₹')) return 'INR';

  return null;
}

/**
 * Detects currency symbol / code from string
 */
export function extractCurrency(raw: any, fallback: string = 'ILS'): string {
  return detectCurrencyFromValue(raw) || fallback;
}

/**
 * Transforms raw file rows into normalized TransformedImportRows using the comprehensive mapping
 */
export function transformRowsWithMapping(
  rows: Record<string, any>[],
  mapping: ColumnMapping,
  businessMappings: BusinessMapping[],
  categories: Category[],
  formattedRows?: Record<string, string>[]
): TransformedImportRow[] {
  return rows.map((row, index) => {
    const formattedRow = formattedRows?.[index];

    // 1. Dates (Billing Date prioritized as primary accounting date, falling back to Transaction Date)
    const rawTxDate = mapping.dateColumn ? row[mapping.dateColumn] : null;
    const rawBillingDate = mapping.billingDateColumn ? row[mapping.billingDateColumn] : null;
    
    const parsedTxDate = parseDateValue(rawTxDate);
    const parsedBillingDate = rawBillingDate ? parseDateValue(rawBillingDate) : null;
    const fallbackBillingDate = mapping.defaultBillingDate ? parseDateValue(mapping.defaultBillingDate) : null;
    
    // Effective primary date: prioritize billing date so transactions appear in their billing month
    const finalTxDate = parsedBillingDate || fallbackBillingDate || parsedTxDate || new Date().toISOString().split('T')[0];
    const finalBillingDate = parsedBillingDate || fallbackBillingDate || parsedTxDate || null;

    // 2. Payee / Merchant Name
    const rawPayee = mapping.payeeColumn ? row[mapping.payeeColumn] : '';
    const payeeName = String(rawPayee ?? '').trim() || 'Unknown Payee';

    // 3. Original Transaction Amount (parsed first so a 0/blank billing amount with a valid tx amount stays valid)
    let originalAmount: number | null = null;
    if (mapping.originalAmountColumn && row[mapping.originalAmountColumn] !== '' && row[mapping.originalAmountColumn] !== undefined && row[mapping.originalAmountColumn] !== null) {
      originalAmount = parseAmountValue(row[mapping.originalAmountColumn]);
    }

    // 4. Billing Amount (in household currency)
    let amount = 0;
    let transactionType: TransactionType = 'expense';
    let isValid = true;
    let validationError = '';

    if (mapping.amountMode === 'debit_credit') {
      const debitVal = mapping.debitColumn ? parseAmountValue(row[mapping.debitColumn]) : null;
      const creditVal = mapping.creditColumn ? parseAmountValue(row[mapping.creditColumn]) : null;

      if (creditVal && creditVal > 0) {
        amount = creditVal;
        transactionType = 'income';
      } else if (debitVal && debitVal > 0) {
        amount = debitVal;
        transactionType = 'expense';
      } else if (debitVal !== null && debitVal !== 0) {
        amount = Math.abs(debitVal);
        transactionType = debitVal < 0 ? 'income' : 'expense';
      } else {
        amount = 0;
      }
    } else {
      // Single amount column
      const parsedAmount = mapping.amountColumn ? parseAmountValue(row[mapping.amountColumn]) : null;
      if (parsedAmount === null) {
        if (originalAmount !== null) {
          // Blank/unbilled amount with a valid original transaction amount (e.g. waived fee / 0 billing)
          amount = 0;
          transactionType = 'expense';
        } else {
          isValid = false;
          validationError = 'Invalid amount';
        }
      } else {
        let finalAmount = parsedAmount;
        if (mapping.reverseAmountSign) {
          finalAmount = -finalAmount;
        }

        if (finalAmount < 0) {
          amount = Math.abs(finalAmount);
          transactionType = 'expense';
        } else {
          amount = finalAmount;
          transactionType = 'expense';
        }
      }
    }

    // 5. Original Transaction Currency
    let originalCurrency: string | null = null;

    const detectedCurrency =
      (mapping.originalCurrencyColumn
        ? detectCurrencyFromValue(formattedRow?.[mapping.originalCurrencyColumn] ?? row[mapping.originalCurrencyColumn])
        : null) ||
      (mapping.originalAmountColumn
        ? detectCurrencyFromValue(formattedRow?.[mapping.originalAmountColumn] ?? row[mapping.originalAmountColumn])
        : null) ||
      (mapping.amountColumn
        ? detectCurrencyFromValue(formattedRow?.[mapping.amountColumn] ?? row[mapping.amountColumn])
        : null) ||
      (mapping.debitColumn
        ? detectCurrencyFromValue(formattedRow?.[mapping.debitColumn] ?? row[mapping.debitColumn])
        : null) ||
      (mapping.creditColumn
        ? detectCurrencyFromValue(formattedRow?.[mapping.creditColumn] ?? row[mapping.creditColumn])
        : null);

    originalCurrency = detectedCurrency || mapping.defaultOriginalCurrency || 'ILS';

    if (!parsedTxDate && !parsedBillingDate && !fallbackBillingDate) {
      isValid = false;
      validationError = validationError ? `${validationError}, Invalid date` : 'Invalid date format';
    }

    // 5. Auto-categorization using Business Mapping rules & Category column
    let categoryId: string | null = null;
    let autoMatchedRule: string | undefined;

    if (mapping.categoryColumn && row[mapping.categoryColumn]) {
      const rawCat = String(row[mapping.categoryColumn]).trim().toLowerCase();
      const matchedCat = categories.find((c) => c.name.toLowerCase() === rawCat);
      if (matchedCat) {
        categoryId = matchedCat.id;
      }
    }

    if (!categoryId && payeeName) {
      const cleanPayee = payeeName.toUpperCase();
      const matchedRule = businessMappings.find((rule) =>
        cleanPayee.includes(rule.pattern.toUpperCase())
      );
      if (matchedRule) {
        categoryId = matchedRule.category_id;
        autoMatchedRule = matchedRule.pattern;
      }
    }

    // 6. Card / Payment Method (Bulk override or Column)
    let paymentMethod = 'credit_card';
    if (mapping.bulkPaymentMethod && mapping.bulkPaymentMethod.trim()) {
      paymentMethod = mapping.bulkPaymentMethod.trim();
    } else if (mapping.paymentMethodColumn && row[mapping.paymentMethodColumn]) {
      paymentMethod = String(row[mapping.paymentMethodColumn]).trim() || 'credit_card';
    }

    // Card Digits
    let cardDigits: string | null = null;
    if (mapping.cardDigitsColumn && row[mapping.cardDigitsColumn]) {
      const digitsMatch = String(row[mapping.cardDigitsColumn]).match(/\d{4}/);
      if (digitsMatch) {
        cardDigits = digitsMatch[0];
      }
    }

    // 7. Remarks & Reference Numbers
    let notes: string | null = null;
    let referenceNumber: string | null = null;
    let statementCategory: string | null = null;

    if (mapping.notesColumn && row[mapping.notesColumn]) {
      notes = String(row[mapping.notesColumn]).trim() || null;
    }

    if (mapping.referenceColumn && row[mapping.referenceColumn]) {
      referenceNumber = String(row[mapping.referenceColumn]).trim() || null;
      if (referenceNumber) {
        notes = notes ? `${notes} (שובר: ${referenceNumber})` : `שובר: ${referenceNumber}`;
      }
    }

    if (mapping.categoryColumn && row[mapping.categoryColumn]) {
      statementCategory = String(row[mapping.categoryColumn]).trim() || null;
    }

    return {
      id: `imp-${index + 1}-${Date.now()}`,
      originalRowIndex: index + 1,
      date: finalTxDate,
      billing_date: finalBillingDate,
      payee_name: payeeName,
      amount,
      original_amount: originalAmount ?? amount,
      original_currency: originalCurrency || 'ILS',
      transaction_type: transactionType,
      category_id: categoryId,
      auto_matched_rule: autoMatchedRule,
      payment_method: paymentMethod,
      card_last_digits: cardDigits,
      notes,
      reference_number: referenceNumber,
      statement_category: statementCategory,
      is_hidden: false, // Default to active (not hidden)
      isValid,
      validationError,
      selected: isValid, // preselect valid rows
    };
  });
}
