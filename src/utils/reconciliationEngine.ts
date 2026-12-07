import { parseCSV, serializeCSV } from './csvParser';

export interface ProductCatalogueRow {
  rowIndex: number; // 0-based index in data rows (1-based CSV row is rowIndex + 2)
  product_id: string;
  parent_product_name: string;
  child_product_name: string;
  item_code: string;
  price: number;
  mrp_price: number;
  stock: number;
  quantity: number;
  unit: string;
  type: string;
  Category: string;
  'Sub-category': string;
  Brand: string;
  Status: string;
  rawColumns: string[];
  originalRecord: Record<string, string>;
  normalizedSizeGrams: number | null;
  normalizedCount: number | null;
}

export interface FarmerExtractRow {
  rowIndex: number;
  productName: string;
  productCategory: string;
  orderedQuantity: number | null;
  deliveredQuantity: number | null;
  unit: string;
  costPrice: number | null;
  packSize: number | null;
  countOfPack: number | null;
  salePrice: number | null;
  mrp: number | null;
  rawRecord: Record<string, string>;
  normalizedPackGrams: number | null;
}

export interface MatchCandidate {
  catalogueRowIndex: number;
  product_id: string;
  item_code: string;
  parent_product_name: string;
  child_product_name: string;
  existingPrice: number;
  existingMrp: number;
  existingStock: number;
  quantity: number;
  unit: string;
  category: string;
  subCategory: string;
  nameScore: number;
  packScore: number;
  categoryScore: number;
  priceProximityScore: number;
  totalConfidence: number;
  matchSignals: string[];
  discrepancyNotes: string[];
}

export interface DataInconsistency {
  id: string;
  severity: 'warning' | 'error' | 'info';
  type:
    | 'unit_mismatch'
    | 'pack_size_mismatch'
    | 'corrupted_id'
    | 'price_anomaly'
    | 'delivery_shortfall'
    | 'missing_value'
    | 'category_mismatch'
    | 'catalogue_integrity';
  title: string;
  description: string;
  farmerProductName?: string;
  catalogueProductId?: string;
  catalogueItemCode?: string;
}

export type MatchStatus = 'matched' | 'ambiguous' | 'unmatched';

export interface ReconciliationItem {
  farmerRow: FarmerExtractRow;
  status: MatchStatus;
  autoStatus: MatchStatus; // Original status before manual override
  manuallyResolved: boolean;
  selectedCandidate: MatchCandidate | null;
  alternateCandidates: MatchCandidate[];
  rejectedCandidates: {
    product_id: string;
    parent_product_name: string;
    reason: string;
  }[];
  hasMultiVariantParent: boolean;
  statusReason: string;
  inconsistencies: DataInconsistency[];
  // Computed update preview when selectedCandidate is present
  updatePreview: {
    oldPrice: number;
    newPrice: number;
    priceDelta: number;
    oldMrp: number;
    newMrp: number;
    mrpDelta: number;
    oldStock: number;
    addedStockDelivered: number;
    addedStockPacks: number;
    addedStockActive: number;
    newStock: number;
  } | null;
}

export type StockAdditionMode = 'delivered_quantity' | 'count_of_pack';

export interface ManualResolutionMap {
  // farmerRow.rowIndex -> action
  [farmerRowIndex: number]: {
    action: 'approve' | 'reject';
    candidateRowIndex?: number;
  };
}

export interface ReconciliationResult {
  catalogueHeaders: string[];
  originalCatalogue: ProductCatalogueRow[];
  updatedCatalogue: ProductCatalogueRow[];
  updatedRawRows: string[][];
  farmerRows: FarmerExtractRow[];
  items: ReconciliationItem[];
  matchedItems: ReconciliationItem[];
  ambiguousItems: ReconciliationItem[];
  unmatchedItems: ReconciliationItem[];
  catalogueInconsistencies: DataInconsistency[];
  allInconsistencies: DataInconsistency[];
  summary: {
    totalCatalogueRows: number;
    totalFarmerRows: number;
    matchedCount: number;
    ambiguousCount: number;
    unmatchedCount: number;
    totalStockAdded: number;
    inconsistencyCount: number;
  };
}

// Bilingual & domain synonym map for Indian grocery / farm produce items
const SYNONYM_GROUPS: string[][] = [
  ['palak', 'spinach'],
  ['rose apple', 'panneer', 'paneer fruit', 'chambakka'],
  ['lauki', 'bottle gourd'],
  ['jhingi', 'ridge gourd', 'turai'],
  ['kaddu', 'bhopla', 'pumpkin'],
  ['pudina', 'mint'],
  ['gobhi', 'gobi', 'cauliflower', 'phool gobhi'],
  ['chukandar', 'beetroot', 'beet'],
  ['dhaniya', 'coriander', 'cilantro'],
  ['methi', 'fenugreek'],
  ['jeera', 'cumin'],
  ['til', 'sesame'],
  ['tisi', 'agase', 'flaxseed', 'flax'],
  ['imli', 'tamarind'],
  ['haldi', 'turmeric'],
  ['mirch', 'chilli', 'chili'],
  ['nimbu', 'nimma', 'lemon'],
  ['avocado', 'butter fruit'],
  ['jaggery', 'gud', 'bella'],
  ['poha', 'chura', 'beaten rice'],
  ['atta', 'wheat flour', 'gehun'],
  ['curd', 'dahi'],
  ['makkhan', 'butter'],
  ['chana', 'chickpea', 'gram'],
  ['moong', 'mung'],
  ['toor', 'arhar'],
];

// Noise / boilerplate descriptors in catalogue names that do not change core product identity
const NOISE_TOKENS = new Set([
  'natural',
  'naturally',
  'grown',
  'ripen',
  'organic',
  'certified',
  'fresh',
  'freshly',
  'discounted',
  'heavy',
  'weekly',
  'tue',
  'tues',
  'fri',
  'mon',
  'thur',
  'day',
  'after',
  'delivery',
  'from',
  'for',
  'in',
  'with',
  'and',
  'the',
  'of',
  'pc',
  'pcs',
  'piece',
  'pieces',
  'approx',
  'copy',
  'd',
  'f',
  'g',
  'm',
]);

// Processed / non-fresh product keywords to prevent matching fresh produce against drinks/pickles/soaps
const PROCESSED_PRODUCT_KEYWORDS = new Set([
  'drink',
  'kanji',
  'pickle',
  'pickel',
  'achar',
  'soap',
  'oil',
  'powder',
  'podi',
  'murabba',
  'candy',
  'laddoo',
  'laddu',
  'barfi',
  'burfi',
  'peda',
  'lassi',
  'batter',
  'noodles',
  'pasta',
  'vermicelli',
  'papad',
  'amawat',
  'murukku',
  'muruku',
  'chikki',
  'basket',
  'combo',
  'kit',
]);

export function parseSafeNumber(val: string | number | undefined | null): number | null {
  if (val === undefined || val === null) return null;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (cleaned === '' || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses Hindi and English weight/size expressions from child_product_name, quantity, and unit.
 * Returns normalized weight in grams (if weight-based) or count (if piece/bundle).
 */
export function parseCatalogueSize(
  childName: string,
  quantity: number | null,
  unit: string
): { grams: number | null; count: number | null } {
  const u = (unit || '').toLowerCase().trim();
  const child = (childName || '').toLowerCase().trim();

  // Direct unit conversion if quantity is valid
  if (quantity !== null && quantity > 0) {
    if (u === 'kg' || u === 'kgs' || u === 'kilo') {
      return { grams: quantity * 1000, count: null };
    }
    if (u === 'gm' || u === 'gms' || u === 'g' || u === 'gram' || u === 'grams' || u === '250gm') {
      return { grams: quantity, count: null };
    }
    if (u === 'ltr' || u === 'liter' || u === 'litre') {
      return { grams: quantity * 1000, count: null };
    }
    if (u === 'ml') {
      return { grams: quantity, count: null };
    }
  }

  // Also check if child_product_name contains explicit gram ranges like "950 - 1050 gm" or "450-550 gm"
  const rangeMatch = child.match(/(\d+)\s*-\s*(\d+)\s*(gm|g|kg)/i);
  let inferredGrams: number | null = null;
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    const mid = (low + high) / 2;
    inferredGrams = rangeMatch[3].toLowerCase() === 'kg' ? mid * 1000 : mid;
  } else if (child.includes('ढाई सौ') || child.includes('two fifty') || child.includes('twofifty')) {
    inferredGrams = 250;
  } else if (child.includes('आधा किलो') || child.includes('half kilo') || child.includes('500')) {
    inferredGrams = 500;
  } else if (child.includes('एक किलो') || child.includes('one kilo')) {
    inferredGrams = 1000;
  }

  if (u === 'piece' || u === 'bundle' || u === 'punnet') {
    return { grams: inferredGrams, count: quantity ?? 1 };
  }

  return { grams: inferredGrams, count: quantity };
}

export function parseFarmerPackSize(
  packSize: number | null,
  unit: string
): { grams: number | null; count: number | null } {
  const u = (unit || '').toLowerCase().trim();
  if (packSize === null) return { grams: null, count: null };
  if (u === 'kg' || u === 'kgs' || u === 'kilo') {
    return { grams: Math.round(packSize * 1000), count: null };
  }
  if (u === 'gm' || u === 'gms' || u === 'g' || u === 'gram') {
    return { grams: Math.round(packSize), count: null };
  }
  if (u === 'piece' || u === 'pc' || u === 'bundle') {
    return { grams: null, count: packSize };
  }
  return { grams: null, count: packSize };
}

/**
 * Normalizes spelling variations and common phonetic equivalents
 */
export function normalizeToken(token: string): string {
  let t = token.toLowerCase().trim();
  // Strip trailing plural 's' or 'es' carefully
  if (t === 'mangoes') return 'mango';
  if (t === 'tomatoes') return 'tomato';
  if (t === 'potatoes') return 'potato';
  if (t === 'berries') return 'berry';
  if (t === 'leaves') return 'leaf';
  if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us')) {
    t = t.slice(0, -1);
  }
  // Phonetic / spelling normalizations
  if (t === 'panneer') return 'panneer';
  if (t === 'desahri' || t === 'dasahri') return 'dasheri';
  if (t === 'alphanso' || t === 'hafoos') return 'alphonso';
  if (t === 'pickel') return 'pickle';
  return t;
}

// Pre-computed fast token -> synonym group index map
const TOKEN_SYNONYM_GROUP = new Map<string, number>();

function initSynonymMap() {
  SYNONYM_GROUPS.forEach((group, groupIdx) => {
    for (const phrase of group) {
      const normalizedPhrase = phrase
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .map(normalizeToken)
        .join(' ');
      TOKEN_SYNONYM_GROUP.set(normalizedPhrase, groupIdx);
    }
  });
}
initSynonymMap();

const EXTRACTED_TOKEN_CACHE = new Map<
  string,
  {
    allTokens: string[];
    coreTokens: string[];
    parentheticalTokens: string[];
    cleanPhrase: string;
    aliasBranches: string[][];
    hasProcessedKeyword: boolean;
  }
>();

/**
 * Extracts primary tokens (outside parentheses) and modifier tokens (inside parentheses)
 * with memoization for instant multi-row reconciliation.
 */
export function extractProductTokens(rawName: string): {
  allTokens: string[];
  coreTokens: string[];
  parentheticalTokens: string[];
  cleanPhrase: string;
  aliasBranches: string[][];
  hasProcessedKeyword: boolean;
} {
  const cached = EXTRACTED_TOKEN_CACHE.get(rawName);
  if (cached) return cached;

  // Remove non-ASCII (Devanagari etc.) and split parenthetical expressions
  const asciiOnly = rawName.replace(/[^\x00-\x7F]+/g, ' ');

  const parentheticalMatches: string[] = [];
  const withoutParens = asciiOnly.replace(/\(([^)]*)\)/g, (_, inner) => {
    parentheticalMatches.push(inner);
    return ' ';
  });

  // Also strip trailing weight/count tags like ", 1 pc" or "- 500 gm"
  const withoutWeightSuffix = withoutParens
    .replace(/\b\d+(\.\d+)?\s*(pc|pcs|kg|gm|g|ml|ltr|bundle|piece)\b/gi, ' ')
    .replace(/\b(rs|inr)\.?\s*\d+/gi, ' ');

  const rawPrimaryTokens = withoutWeightSuffix
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(normalizeToken)
    .filter((t) => t.length > 1 && !/^\d+$/.test(t));

  const coreFiltered = rawPrimaryTokens.filter((t) => !NOISE_TOKENS.has(t));
  const coreTokens = coreFiltered.length > 0 ? coreFiltered : rawPrimaryTokens;

  const parentheticalTokens = parentheticalMatches
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(normalizeToken)
    .filter((t) => t.length > 1 && !NOISE_TOKENS.has(t) && !/^\d+$/.test(t));

  const allTokens = Array.from(new Set([...coreTokens, ...parentheticalTokens]));

  // Precompute slash/pipe/hyphen alias branches
  const aliasBranches = withoutParens
    .split(/[/|-]/)
    .map((branch) =>
      branch
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map(normalizeToken)
        .filter((t) => t.length > 1 && !NOISE_TOKENS.has(t) && !/^\d+$/.test(t))
    )
    .filter((tokens) => tokens.length > 0);

  const hasProcessedKeyword = coreTokens.some((t) => PROCESSED_PRODUCT_KEYWORDS.has(t));

  const result = {
    allTokens,
    coreTokens,
    parentheticalTokens,
    cleanPhrase: coreTokens.join(' '),
    aliasBranches,
    hasProcessedKeyword,
  };
  EXTRACTED_TOKEN_CACHE.set(rawName, result);
  return result;
}

/**
 * Levenshtein distance between two strings
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function tokenSimilarity(t1: string, t2: string): number {
  if (t1 === t2) return 1.0;
  const g1 = TOKEN_SYNONYM_GROUP.get(t1);
  if (g1 !== undefined && g1 === TOKEN_SYNONYM_GROUP.get(t2)) {
    return 0.96;
  }
  // Edit distance for spelling typos (only for tokens of length >= 4 and length diff <= 2)
  if (t1.length >= 4 && t2.length >= 4 && Math.abs(t1.length - t2.length) <= 2) {
    const dist = levenshteinDistance(t1, t2);
    const maxLen = Math.max(t1.length, t2.length);
    if (dist === 1) return 0.88;
    if (dist === 2 && maxLen >= 7 && t1[0] === t2[0]) return 0.78;
  }
  return 0;
}

/**
 * Computes intelligent name similarity between a Farmer Extract product name
 * and a Catalogue parent_product_name (handling spelling, wording, synonyms, and sequence).
 */
export function computeProductNameMatch(
  farmerName: string,
  catalogueParentName: string
): {
  score: number;
  isParentheticalOnlyMatch: boolean;
  isProcessedMismatch: boolean;
  signals: string[];
} {
  const fExt = extractProductTokens(farmerName);
  const cExt = extractProductTokens(catalogueParentName);
  const signals: string[] = [];

  if (fExt.coreTokens.length === 0 || cExt.coreTokens.length === 0) {
    return { score: 0, isParentheticalOnlyMatch: false, isProcessedMismatch: false, signals: [] };
  }

  // Check if farmer product is fresh produce (doesn't contain processed keywords)
  // while catalogue product IS a processed item (Drink, Kanji, Pickle, Soap, Oil, Powder, etc.)
  const farmerHasProcessed = fExt.hasProcessedKeyword;
  const catalogueHasProcessed = cExt.hasProcessedKeyword;
  const isProcessedMismatch = !farmerHasProcessed && catalogueHasProcessed;

  // Phrase-level synonym check (e.g. "rose apple" <-> "rose apple / panneer")
  const fPhrase = fExt.cleanPhrase;
  const cPhrase = cExt.cleanPhrase;

  if (fPhrase === cPhrase) {
    signals.push('Exact core name match');
    return {
      score: 1.0,
      isParentheticalOnlyMatch: false,
      isProcessedMismatch,
      signals,
    };
  }

  // Token-by-token alignment against catalogue CORE tokens (order-independent)
  let coreMatchedWeight = 0;
  let allMatchedWeight = 0;
  let exactTokenHits = 0;
  let synonymHits = 0;
  let fuzzyTypoHits = 0;

  for (const fTok of fExt.coreTokens) {
    let bestCoreSim = 0;
    for (const cTok of cExt.coreTokens) {
      const sim = tokenSimilarity(fTok, cTok);
      if (sim > bestCoreSim) bestCoreSim = sim;
    }

    let bestAllSim = bestCoreSim;
    for (const pTok of cExt.parentheticalTokens) {
      const sim = tokenSimilarity(fTok, pTok);
      if (sim > bestAllSim) bestAllSim = sim;
    }

    coreMatchedWeight += bestCoreSim;
    allMatchedWeight += bestAllSim;

    if (bestCoreSim === 1.0) exactTokenHits++;
    else if (bestCoreSim >= 0.95) synonymHits++;
    else if (bestCoreSim >= 0.75) fuzzyTypoHits++;
  }

  // Check if match only happened inside catalogue parentheses (e.g., "(Beetroot)" or "(From Ooty)")
  const isParentheticalOnlyMatch = coreMatchedWeight === 0 && allMatchedWeight > 0;

  // When primary core tokens already match (coreMatchedWeight >= 1.0), allow farmer qualifiers
  // that match catalogue parenthetical qualifiers (e.g. "Banana Raw Curry" -> "Raw Banana (For Curry)")
  // to contribute to coverage.
  const effectiveFarmerMatchedWeight =
    coreMatchedWeight >= 1.0 ? allMatchedWeight : coreMatchedWeight;

  let bestBranchScore = 0;
  const fPhraseGroup = TOKEN_SYNONYM_GROUP.get(fPhrase);
  for (const branchTokens of cExt.aliasBranches) {
    const bPhrase = branchTokens.join(' ');
    if (fPhraseGroup !== undefined && fPhraseGroup === TOKEN_SYNONYM_GROUP.get(bPhrase)) {
      bestBranchScore = 0.98;
      synonymHits++;
      break;
    }
    let fCovered = 0;
    for (const fTok of fExt.coreTokens) {
      let best = 0;
      for (const bTok of branchTokens) {
        const s = tokenSimilarity(fTok, bTok);
        if (s > best) best = s;
      }
      if (best === 0 && coreMatchedWeight >= 1.0) {
        for (const pTok of cExt.parentheticalTokens) {
          const s = tokenSimilarity(fTok, pTok);
          if (s > best) best = s;
        }
      }
      fCovered += best;
    }
    let bCovered = 0;
    for (const bTok of branchTokens) {
      let best = 0;
      for (const fTok of fExt.coreTokens) {
        const s = tokenSimilarity(bTok, fTok);
        if (s > best) best = s;
      }
      bCovered += best;
    }
    const fRatio = fCovered / fExt.coreTokens.length;
    const bRatio = bCovered / branchTokens.length;
    const branchF1 = fRatio + bRatio > 0 ? (2 * fRatio * bRatio) / (fRatio + bRatio) : 0;
    if (branchF1 > bestBranchScore) {
      bestBranchScore = branchF1;
    }
  }

  const farmerCoverage = effectiveFarmerMatchedWeight / fExt.coreTokens.length;

  let cCoveredTotal = 0;
  for (const cTok of cExt.coreTokens) {
    const best = Math.max(0, ...fExt.coreTokens.map((fTok) => tokenSimilarity(cTok, fTok)));
    cCoveredTotal += best;
  }
  const catalogueCoverage = cCoveredTotal / cExt.coreTokens.length;
  const overallF1 =
    farmerCoverage + catalogueCoverage > 0
      ? (2 * farmerCoverage * catalogueCoverage) / (farmerCoverage + catalogueCoverage)
      : 0;

  let finalScore = Math.max(bestBranchScore, overallF1);

  // Penalize partial 1-of-2 token matches when the unmatched token is the primary head noun or color/type distinguisher
  // e.g. "Lettuce Green" matching "Green Moong" (only "green" matched, "lettuce" missing!)
  // or "Mint Leaves" matching "Coriander Leaves" (only "leaves" matched, "mint" missing!)
  // or "Water Apple" vs "Rose Apple" (only "apple" matched, "rose" vs "water" conflict!)
  const genericModifiers = new Set([
    'green',
    'red',
    'yellow',
    'black',
    'white',
    'brown',
    'leaf',
    'leaves',
    'seed',
    'fruit',
    'raw',
    'desi',
    'local',
    'ooty',
    'apple',
    'banana',
    'mango',
    'gourd',
    'chana',
    'moong',
    'daal',
    'dal',
    'rice',
  ]);

  if (fExt.coreTokens.length >= 2 && farmerCoverage < 0.85) {
    // Identify which farmer tokens actually matched
    const matchedFarmerTokens = fExt.coreTokens.filter((fTok) =>
      cExt.coreTokens.some((cTok) => tokenSimilarity(fTok, cTok) >= 0.75)
    );
    const unmatchedFarmerTokens = fExt.coreTokens.filter(
      (fTok) => !matchedFarmerTokens.includes(fTok)
    );

    // If ONLY a generic modifier/color/category noun matched (like "green", "leaves", "raw", "banana", "apple")
    // while the specific distinguishing token ("lettuce", "mint", "beetroot", "rose") did NOT match:
    if (
      matchedFarmerTokens.length > 0 &&
      matchedFarmerTokens.every((t) => genericModifiers.has(t)) &&
      unmatchedFarmerTokens.length > 0
    ) {
      finalScore = Math.min(finalScore, 0.35);
    }
  }

  // If all farmer tokens matched in the core catalogue name, boost score
  if (farmerCoverage >= 0.95 && bestBranchScore >= 0.95) {
    finalScore = Math.max(finalScore, 0.96);
  }

  if (exactTokenHits === fExt.coreTokens.length && cExt.coreTokens.length > fExt.coreTokens.length) {
    signals.push('All product tokens matched (with catalogue qualifiers)');
  } else if (exactTokenHits === fExt.coreTokens.length) {
    signals.push('All product tokens matched');
  }
  if (synonymHits > 0) {
    signals.push('Bilingual / botanical synonym matched');
  }
  if (fuzzyTypoHits > 0) {
    signals.push('Fuzzy spelling variation resolved');
  }
  // Check if token sequence differed
  if (fExt.coreTokens.length >= 2 && finalScore >= 0.8) {
    const fOrder = fExt.coreTokens.join(' ');
    const cOrder = cExt.coreTokens.filter((t) => fExt.coreTokens.includes(t)).join(' ');
    if (fOrder !== cOrder && cOrder.length > 0) {
      signals.push('Word sequence variation normalized');
    }
  }

  if (isParentheticalOnlyMatch) {
    finalScore = 0.25;
  }
  if (isProcessedMismatch) {
    finalScore = Math.min(finalScore, 0.28);
  }

  return {
    score: Number(finalScore.toFixed(4)),
    isParentheticalOnlyMatch,
    isProcessedMismatch,
    signals,
  };
}

let lastCatalogueCSVText = '';
let lastCatalogueParsed: {
  headers: string[];
  rows: ProductCatalogueRow[];
  rawRows: string[][];
} | null = null;

export function parseCatalogueCSV(csvText: string): {
  headers: string[];
  rows: ProductCatalogueRow[];
  rawRows: string[][];
} {
  if (csvText === lastCatalogueCSVText && lastCatalogueParsed) {
    return {
      headers: [...lastCatalogueParsed.headers],
      rows: lastCatalogueParsed.rows.map((r) => ({
        ...r,
        rawColumns: [...r.rawColumns],
        originalRecord: { ...r.originalRecord },
      })),
      rawRows: lastCatalogueParsed.rawRows.map((cols) => [...cols]),
    };
  }

  const parsed = parseCSV(csvText);
  const rows: ProductCatalogueRow[] = parsed.rows.map((r, idx) => {
    const quantity = parseSafeNumber(r['quantity']) ?? 0;
    const unit = r['unit'] ?? '';
    const childName = r['child_product_name'] ?? '';
    const normSize = parseCatalogueSize(childName, quantity, unit);

    return {
      rowIndex: idx,
      product_id: r['product_id'] ?? '',
      parent_product_name: r['parent_product_name'] ?? '',
      child_product_name: childName,
      item_code: r['item_code'] ?? '',
      price: parseSafeNumber(r['price']) ?? 0,
      mrp_price: parseSafeNumber(r['mrp_price']) ?? 0,
      stock: parseSafeNumber(r['stock']) ?? 0,
      quantity,
      unit,
      type: r['type'] ?? '',
      Category: r['Category'] ?? '',
      'Sub-category': r['Sub-category'] ?? '',
      Brand: r['Brand'] ?? '',
      Status: r['Status'] ?? '',
      rawColumns: [...(parsed.rawRows[idx] || [])],
      originalRecord: { ...r },
      normalizedSizeGrams: normSize.grams,
      normalizedCount: normSize.count,
    };
  });

  lastCatalogueCSVText = csvText;
  lastCatalogueParsed = {
    headers: parsed.headers,
    rows,
    rawRows: parsed.rawRows,
  };

  return {
    headers: [...parsed.headers],
    rows: rows.map((r) => ({
      ...r,
      rawColumns: [...r.rawColumns],
      originalRecord: { ...r.originalRecord },
    })),
    rawRows: parsed.rawRows.map((cols) => [...cols]),
  };
}

export function parseFarmerExtractCSV(csvText: string): {
  headers: string[];
  rows: FarmerExtractRow[];
} {
  const parsed = parseCSV(csvText);
  const rows: FarmerExtractRow[] = parsed.rows.map((r, idx) => {
    // Support flexible header names in case reusable files have slight variations
    const productName =
      r['Product name'] ?? r['Product Name'] ?? r['product_name'] ?? r['Product'] ?? '';
    const productCategory =
      r['Product Category'] ?? r['Category'] ?? r['Sub-category'] ?? '';
    const orderedQuantity = parseSafeNumber(
      r['Ordered Quantity'] ?? r['Ordered Qnty'] ?? r['ordered_quantity']
    );
    const deliveredQuantity = parseSafeNumber(
      r['Delivered Qnty'] ?? r['Delivered Quantity'] ?? r['delivered_quantity']
    );
    const unit = r['Unit'] ?? r['unit'] ?? '';
    const costPrice = parseSafeNumber(r['Cost Price'] ?? r['cost_price']);
    const packSize = parseSafeNumber(r['Pack Size'] ?? r['pack_size']);
    const countOfPack = parseSafeNumber(r['Count of Pack'] ?? r['count_of_pack']);
    const salePrice = parseSafeNumber(r['Sale Price'] ?? r['price'] ?? r['sale_price']);
    const mrp = parseSafeNumber(r['MRP'] ?? r['mrp_price'] ?? r['mrp']);

    const normPack = parseFarmerPackSize(packSize, unit);

    return {
      rowIndex: idx,
      productName: productName.trim(),
      productCategory: productCategory.trim(),
      orderedQuantity,
      deliveredQuantity,
      unit: unit.trim(),
      costPrice,
      packSize,
      countOfPack,
      salePrice,
      mrp,
      rawRecord: { ...r },
      normalizedPackGrams: normPack.grams,
    };
  });

  return {
    headers: parsed.headers,
    rows,
  };
}

/**
 * Audits catalogue-wide data inconsistencies (duplicate IDs, Sale Price > MRP, malformed IDs).
 */
export function auditCatalogueInconsistencies(
  catalogueRows: ProductCatalogueRow[]
): DataInconsistency[] {
  const issues: DataInconsistency[] = [];
  const seenItemCodes = new Map<string, number>();

  for (const row of catalogueRows) {
    // Check if price > mrp_price
    if (row.price > row.mrp_price && row.mrp_price > 0) {
      issues.push({
        id: `cat-price-gt-mrp-${row.rowIndex}`,
        severity: 'warning',
        type: 'catalogue_integrity',
        title: `Catalogue Sale Price exceeds MRP (${row.parent_product_name.trim()})`,
        description: `Row ${row.rowIndex + 2} (ID: ${row.product_id}, Item Code: ${row.item_code}) has existing Sale Price ₹${row.price} > MRP ₹${row.mrp_price}.`,
        catalogueProductId: row.product_id,
        catalogueItemCode: row.item_code,
      });
    }

    // Check malformed hex-like product_id such as "0x4r"
    if (/^0x/i.test(row.product_id)) {
      issues.push({
        id: `cat-corrupt-id-${row.rowIndex}`,
        severity: 'warning',
        type: 'corrupted_id',
        title: `Malformed Product ID "${row.product_id}" on ${row.parent_product_name.trim()}`,
        description: `Row ${row.rowIndex + 2} (Item Code: ${row.item_code}) uses non-standard product_id "${row.product_id}". Preserved as-is per field preservation rules.`,
        catalogueProductId: row.product_id,
        catalogueItemCode: row.item_code,
      });
    }

    // Check duplicate item_code
    if (row.item_code) {
      const prevRow = seenItemCodes.get(row.item_code);
      if (prevRow !== undefined) {
        issues.push({
          id: `cat-dup-code-${row.rowIndex}`,
          severity: 'info',
          type: 'catalogue_integrity',
          title: `Duplicate Item Code ${row.item_code}`,
          description: `Item code ${row.item_code} appears on both Row ${prevRow + 2} and Row ${row.rowIndex + 2} (${row.parent_product_name.trim()}).`,
          catalogueProductId: row.product_id,
          catalogueItemCode: row.item_code,
        });
      } else {
        seenItemCodes.set(row.item_code, row.rowIndex);
      }
    }
  }

  return issues;
}

/**
 * Main reconciliation engine: matches Farmer Extract rows against Product Catalogue rows,
 * flags ambiguous matches and unmatched products, records data inconsistencies,
 * and produces the updated Product Catalogue preserving all other fields unmodified.
 */
export function runReconciliation(
  catalogueCSVText: string,
  farmerCSVText: string,
  options: {
    stockMode?: StockAdditionMode;
    manualResolutions?: ManualResolutionMap;
  } = {}
): ReconciliationResult {
  const stockMode: StockAdditionMode = options.stockMode ?? 'delivered_quantity';
  const manualResolutions: ManualResolutionMap = options.manualResolutions ?? {};

  const parsedCatalogue = parseCatalogueCSV(catalogueCSVText);
  const parsedFarmer = parseFarmerExtractCSV(farmerCSVText);

  const catalogueInconsistencies = auditCatalogueInconsistencies(parsedCatalogue.rows);
  const items: ReconciliationItem[] = [];

  for (const fRow of parsedFarmer.rows) {
    const itemInconsistencies: DataInconsistency[] = [];
    const rejectedCandidates: {
      product_id: string;
      parent_product_name: string;
      reason: string;
    }[] = [];

    // Check for missing values in Farmer Extract row
    if (fRow.deliveredQuantity === null || fRow.deliveredQuantity < 0) {
      itemInconsistencies.push({
        id: `farmer-missing-qty-${fRow.rowIndex}`,
        severity: 'error',
        type: 'missing_value',
        title: `Missing or invalid Delivered Quantity for "${fRow.productName}"`,
        description: `Farmer extract row ${fRow.rowIndex + 2} has no valid Delivered Qnty; stock quantity will remain unchanged.`,
        farmerProductName: fRow.productName,
      });
    }
    if (fRow.salePrice === null || fRow.mrp === null) {
      itemInconsistencies.push({
        id: `farmer-missing-price-${fRow.rowIndex}`,
        severity: 'warning',
        type: 'missing_value',
        title: `Missing pricing field for "${fRow.productName}"`,
        description: `Farmer extract row ${fRow.rowIndex + 2} is missing Sale Price or MRP; existing catalogue value will be preserved as fallback.`,
        farmerProductName: fRow.productName,
      });
    }
    if (
      fRow.salePrice !== null &&
      fRow.mrp !== null &&
      fRow.salePrice > fRow.mrp
    ) {
      itemInconsistencies.push({
        id: `farmer-price-gt-mrp-${fRow.rowIndex}`,
        severity: 'warning',
        type: 'price_anomaly',
        title: `Sale Price exceeds MRP for "${fRow.productName}"`,
        description: `Farmer extract specifies Sale Price ₹${fRow.salePrice} > MRP ₹${fRow.mrp}.`,
        farmerProductName: fRow.productName,
      });
    }

    // Check delivery shortfall (Ordered > Delivered)
    if (
      fRow.orderedQuantity !== null &&
      fRow.deliveredQuantity !== null &&
      fRow.deliveredQuantity < fRow.orderedQuantity
    ) {
      itemInconsistencies.push({
        id: `farmer-shortfall-${fRow.rowIndex}`,
        severity: 'info',
        type: 'delivery_shortfall',
        title: `Partial Delivery Shortfall on "${fRow.productName}"`,
        description: `Ordered ${fRow.orderedQuantity} ${fRow.unit}, but Farmer Extract reports ${fRow.deliveredQuantity} ${fRow.unit} delivered (${fRow.orderedQuantity - fRow.deliveredQuantity} ${fRow.unit} short). Stock uses Delivered Quantity (${fRow.deliveredQuantity}).`,
        farmerProductName: fRow.productName,
      });
    }

    // Score all catalogue rows
    const candidateList: MatchCandidate[] = [];

    for (const cRow of parsedCatalogue.rows) {
      const nameMatch = computeProductNameMatch(fRow.productName, cRow.parent_product_name);

      const TRIVIAL_OVERLAP_TOKENS = new Set([
        'leaf',
        'leaves',
        'green',
        'red',
        'yellow',
        'raw',
        'fresh',
      ]);

      if (nameMatch.isParentheticalOnlyMatch) {
        const fTokens = extractProductTokens(fRow.productName).coreTokens;
        const cParens = extractProductTokens(cRow.parent_product_name).parentheticalTokens;
        const overlappedNonTrivial = fTokens.some(
          (ft) => !TRIVIAL_OVERLAP_TOKENS.has(ft) && cParens.includes(ft)
        );
        if (overlappedNonTrivial) {
          rejectedCandidates.push({
            product_id: cRow.product_id,
            parent_product_name: cRow.parent_product_name.trim(),
            reason: `Matched only parenthetical modifier in "${cRow.parent_product_name.trim()}", not core product type`,
          });
        }
        continue;
      }

      if (nameMatch.isProcessedMismatch && nameMatch.score < 0.5) {
        // Check if any non-trivial token overlapped so we log relevant rejected false positives (like Beetroot -> Kanji Drink)
        const fTokens = extractProductTokens(fRow.productName).coreTokens;
        const cAll = extractProductTokens(cRow.parent_product_name).allTokens;
        if (fTokens.some((ft) => !TRIVIAL_OVERLAP_TOKENS.has(ft) && cAll.includes(ft))) {
          rejectedCandidates.push({
            product_id: cRow.product_id,
            parent_product_name: cRow.parent_product_name.trim(),
            reason: `Category/type mismatch: "${cRow.parent_product_name.trim()}" is in ${cRow.Category} / ${cRow['Sub-category']} (${cRow.unit}), not fresh ${fRow.productCategory}`,
          });
        }
        continue;
      }

      if (nameMatch.score < 0.45) {
        continue;
      }

      const matchSignals = [...nameMatch.signals];
      const discrepancyNotes: string[] = [];

      // Pack size / unit alignment score
      let packScore = 0.5;
      if (fRow.normalizedPackGrams !== null && cRow.normalizedSizeGrams !== null) {
        const diff = Math.abs(fRow.normalizedPackGrams - cRow.normalizedSizeGrams);
        if (diff <= 50) {
          packScore = 1.0;
          matchSignals.push(
            `Pack size aligned (${fRow.packSize} ${fRow.unit} ≈ ${cRow.quantity} ${cRow.unit})`
          );
        } else {
          packScore = 0.2;
          discrepancyNotes.push(
            `Pack size mismatch: Farmer pack is ${fRow.packSize} ${fRow.unit} (${fRow.normalizedPackGrams} gm), catalogue SKU is ${cRow.quantity} ${cRow.unit} (${cRow.child_product_name.trim()})`
          );
        }
      } else if (
        fRow.unit.toLowerCase() === cRow.unit.toLowerCase() &&
        fRow.packSize === cRow.quantity
      ) {
        packScore = 1.0;
        matchSignals.push(`Exact unit & pack match (${cRow.quantity} ${cRow.unit})`);
      } else if (
        fRow.unit.toLowerCase() !== cRow.unit.toLowerCase()
      ) {
        packScore = 0.65;
        discrepancyNotes.push(
          `Unit notation difference: Farmer uses "${fRow.unit}" (Pack Size: ${fRow.packSize}), catalogue uses "${cRow.unit}" (${cRow.child_product_name.trim()})`
        );
      }

      // Category alignment score
      let categoryScore = 0.5;
      const fCat = fRow.productCategory.toLowerCase();
      const cSubCat = cRow['Sub-category'].toLowerCase();
      const cCat = cRow.Category.toLowerCase();
      if (fCat && (cSubCat === fCat || cCat.includes(fCat))) {
        categoryScore = 1.0;
        matchSignals.push(`Sub-category aligned (${cRow['Sub-category']})`);
      } else if (cCat === 'veggies & fruits') {
        categoryScore = 0.8;
        discrepancyNotes.push(
          `Sub-category label differs: Farmer "${fRow.productCategory}" vs Catalogue "${cRow['Sub-category']}"`
        );
      }

      // Price proximity score
      let priceProximityScore = 0.5;
      if (fRow.salePrice !== null && cRow.price > 0) {
        const ratio = Math.min(fRow.salePrice, cRow.price) / Math.max(fRow.salePrice, cRow.price);
        priceProximityScore = ratio;
        if (ratio >= 0.75) {
          matchSignals.push(`Price consistent (₹${cRow.price} → ₹${fRow.salePrice})`);
        } else if (ratio < 0.45) {
          discrepancyNotes.push(
            `Large price deviation: Catalogue price is ₹${cRow.price} (MRP ₹${cRow.mrp_price}) vs Farmer Sale Price ₹${fRow.salePrice} (MRP ₹${fRow.mrp})`
          );
        }
      }

      const totalConfidence = Number(
        (
          nameMatch.score * 0.62 +
          packScore * 0.20 +
          categoryScore * 0.08 +
          priceProximityScore * 0.10
        ).toFixed(4)
      );

      candidateList.push({
        catalogueRowIndex: cRow.rowIndex,
        product_id: cRow.product_id,
        item_code: cRow.item_code,
        parent_product_name: cRow.parent_product_name,
        child_product_name: cRow.child_product_name,
        existingPrice: cRow.price,
        existingMrp: cRow.mrp_price,
        existingStock: cRow.stock,
        quantity: cRow.quantity,
        unit: cRow.unit,
        category: cRow.Category,
        subCategory: cRow['Sub-category'],
        nameScore: nameMatch.score,
        packScore,
        categoryScore,
        priceProximityScore,
        totalConfidence,
        matchSignals,
        discrepancyNotes,
      });
    }

    // Sort candidates by totalConfidence descending
    candidateList.sort((a, b) => b.totalConfidence - a.totalConfidence);

    // Determine match status: matched, ambiguous, or unmatched
    let autoStatus: MatchStatus = 'unmatched';
    let selectedCandidate: MatchCandidate | null = null;
    let alternateCandidates: MatchCandidate[] = [];
    let statusReason = '';
    const highNameCandidates = candidateList.filter((c) => c.nameScore >= 0.8);
    const hasMultiVariantParent = highNameCandidates.length > 1;

    if (candidateList.length === 0 || candidateList[0].nameScore < 0.65) {
      autoStatus = 'unmatched';
      statusReason =
        rejectedCandidates.length > 0
          ? `No matching fresh produce SKU in catalogue (${rejectedCandidates.length} partial false-positive token overlap(s) rejected).`
          : `Product "${fRow.productName}" does not exist in the current Product Catalogue.`;
    } else {
      const top = candidateList[0];
      alternateCandidates = candidateList.slice(1, 5);

      // Check if multiple variants share the parent product name
      if (highNameCandidates.length > 1) {
        // Do we have a clean pack-size disambiguation with consistent pricing?
        const packAlignedCandidates = highNameCandidates.filter((c) => c.packScore >= 0.95);
        if (packAlignedCandidates.length === 1 && top.priceProximityScore >= 0.65) {
          // Example: Yellow Capsicum (0.25 kg = 250 gm matches 0x4r, price 69 -> 55)
          autoStatus = 'matched';
          selectedCandidate = top;
          statusReason = `Matched to ${top.child_product_name.trim()} (${top.quantity} ${top.unit}) via pack-size disambiguation (${fRow.packSize} ${fRow.unit} = ${fRow.normalizedPackGrams} gm) among ${highNameCandidates.length} catalogue variants.`;
        } else {
          // Example: Rose Apple (Farmer Pack Size is 0.25 kg = 250 gm at ₹45/₹50, but catalogue only has 500 gm [ID 22, ₹145/₹150] and 1 kg [ID 23, ₹279/₹300])
          autoStatus = 'ambiguous';
          selectedCandidate = top;
          statusReason = `Ambiguous multi-variant match: "${top.parent_product_name.trim()}" has ${highNameCandidates.length} variants (${highNameCandidates.map((c) => `${c.quantity}${c.unit} [ID:${c.product_id}]`).join(', ')}), and neither matches Farmer Pack Size ${fRow.packSize} ${fRow.unit} (${fRow.normalizedPackGrams ?? ''} gm) or price ₹${fRow.salePrice}. Manual review required.`;
        }
      } else if (top.nameScore >= 0.85 && top.priceProximityScore >= 0.5) {
        autoStatus = 'matched';
        selectedCandidate = top;
        statusReason = `High-confidence match (${Math.round(top.totalConfidence * 100)}%) to SKU ${top.item_code} (ID: ${top.product_id}).`;
      } else {
        autoStatus = 'ambiguous';
        selectedCandidate = top;
        statusReason = `Moderate confidence or pack/price discrepancy on SKU ${top.item_code}; flagged for manual verification.`;
      }
    }

    // Apply manual resolution override if present
    let finalStatus: MatchStatus = autoStatus;
    let manuallyResolved = false;
    const resolution = manualResolutions[fRow.rowIndex];
    if (resolution) {
      manuallyResolved = true;
      if (resolution.action === 'reject') {
        finalStatus = 'unmatched';
        selectedCandidate = null;
        statusReason = 'Manually marked as Unmatched / New Product during review.';
      } else if (resolution.action === 'approve') {
        finalStatus = 'matched';
        if (resolution.candidateRowIndex !== undefined) {
          const found = candidateList.find(
            (c) => c.catalogueRowIndex === resolution.candidateRowIndex
          );
          if (found) {
            selectedCandidate = found;
            alternateCandidates = candidateList.filter(
              (c) => c.catalogueRowIndex !== found.catalogueRowIndex
            );
          }
        }
        if (selectedCandidate) {
          statusReason = `Manually approved match to SKU ${selectedCandidate.item_code} (ID: ${selectedCandidate.product_id}, ${selectedCandidate.quantity} ${selectedCandidate.unit}).`;
        }
      }
    }

    // Record data inconsistencies for matched or ambiguous candidates
    if (selectedCandidate) {
      if (/^0x/i.test(selectedCandidate.product_id)) {
        itemInconsistencies.push({
          id: `item-corrupt-id-${fRow.rowIndex}`,
          severity: 'warning',
          type: 'corrupted_id',
          title: `Corrupted Catalogue Product ID "${selectedCandidate.product_id}"`,
          description: `Matched catalogue row for "${fRow.productName}" has malformed product_id "${selectedCandidate.product_id}" (Item Code: ${selectedCandidate.item_code}). Field preserved unmodified.`,
          farmerProductName: fRow.productName,
          catalogueProductId: selectedCandidate.product_id,
          catalogueItemCode: selectedCandidate.item_code,
        });
      }

      // Check bulk unit vs retail pack count discrepancy (e.g. Yellow Capsicum 2 kg delivered vs 8 packs of 250 gm)
      if (
        fRow.deliveredQuantity !== null &&
        fRow.countOfPack !== null &&
        fRow.deliveredQuantity !== fRow.countOfPack
      ) {
        itemInconsistencies.push({
          id: `item-pack-unit-${fRow.rowIndex}`,
          severity: 'warning',
          type: 'unit_mismatch',
          title: `Bulk Unit vs. Pack Count Difference (${fRow.productName})`,
          description: `Farmer Extract reports Delivered Qnty = ${fRow.deliveredQuantity} ${fRow.unit} with Pack Size = ${fRow.packSize} ${fRow.unit} (Count of Pack = ${fRow.countOfPack}), while catalogue SKU ${selectedCandidate.item_code} is sold in ${selectedCandidate.quantity} ${selectedCandidate.unit} packs.`,
          farmerProductName: fRow.productName,
          catalogueProductId: selectedCandidate.product_id,
          catalogueItemCode: selectedCandidate.item_code,
        });
      } else if (
        fRow.unit.toLowerCase() !== selectedCandidate.unit.toLowerCase()
      ) {
        itemInconsistencies.push({
          id: `item-unit-diff-${fRow.rowIndex}`,
          severity: 'info',
          type: 'unit_mismatch',
          title: `Unit Label Discrepancy (${fRow.productName})`,
          description: `Farmer Extract unit is "${fRow.unit}" while Catalogue SKU ${selectedCandidate.item_code} uses unit "${selectedCandidate.unit}" (${selectedCandidate.child_product_name.trim()}).`,
          farmerProductName: fRow.productName,
          catalogueProductId: selectedCandidate.product_id,
          catalogueItemCode: selectedCandidate.item_code,
        });
      }

      if (selectedCandidate.packScore < 0.5) {
        itemInconsistencies.push({
          id: `item-pack-mismatch-${fRow.rowIndex}`,
          severity: 'warning',
          type: 'pack_size_mismatch',
          title: `Pack Size Discrepancy (${fRow.productName})`,
          description: `Farmer Extract specifies Pack Size ${fRow.packSize} ${fRow.unit} (${fRow.normalizedPackGrams ?? ''} gm) at ₹${fRow.salePrice}, which does not match catalogue variants (${highNameCandidates.map((c) => `${c.quantity} ${c.unit} @ ₹${c.existingPrice}`).join(' / ')}).`,
          farmerProductName: fRow.productName,
          catalogueProductId: selectedCandidate.product_id,
          catalogueItemCode: selectedCandidate.item_code,
        });
      }
    }

    // Compute update preview
    let updatePreview: ReconciliationItem['updatePreview'] = null;
    if (selectedCandidate) {
      const oldPrice = selectedCandidate.existingPrice;
      const newPrice = fRow.salePrice !== null ? fRow.salePrice : oldPrice;
      const oldMrp = selectedCandidate.existingMrp;
      const newMrp = fRow.mrp !== null ? fRow.mrp : oldMrp;
      const oldStock = selectedCandidate.existingStock;
      const addedStockDelivered = fRow.deliveredQuantity !== null ? fRow.deliveredQuantity : 0;
      const addedStockPacks =
        fRow.countOfPack !== null ? fRow.countOfPack : addedStockDelivered;
      const addedStockActive =
        stockMode === 'count_of_pack' ? addedStockPacks : addedStockDelivered;
      const newStock = Number((oldStock + addedStockActive).toFixed(4));

      updatePreview = {
        oldPrice,
        newPrice,
        priceDelta: Number((newPrice - oldPrice).toFixed(2)),
        oldMrp,
        newMrp,
        mrpDelta: Number((newMrp - oldMrp).toFixed(2)),
        oldStock,
        addedStockDelivered,
        addedStockPacks,
        addedStockActive,
        newStock,
      };
    }

    items.push({
      farmerRow: fRow,
      status: finalStatus,
      autoStatus,
      manuallyResolved,
      selectedCandidate,
      alternateCandidates,
      rejectedCandidates,
      hasMultiVariantParent,
      statusReason,
      inconsistencies: itemInconsistencies,
      updatePreview,
    });
  }

  // Clone catalogue rows and apply updates ONLY for items with status === 'matched'
  const priceColIdx = parsedCatalogue.headers.indexOf('price');
  const mrpColIdx = parsedCatalogue.headers.indexOf('mrp_price');
  const stockColIdx = parsedCatalogue.headers.indexOf('stock');

  const updatedCatalogue: ProductCatalogueRow[] = parsedCatalogue.rows.map((row) => ({
    ...row,
    rawColumns: [...row.rawColumns],
    originalRecord: { ...row.originalRecord },
  }));

  const updatedRawRows: string[][] = parsedCatalogue.rawRows.map((cols) => [...cols]);

  for (const item of items) {
    if (item.status === 'matched' && item.selectedCandidate && item.updatePreview) {
      const targetIdx = item.selectedCandidate.catalogueRowIndex;
      const targetRow = updatedCatalogue[targetIdx];
      if (targetRow) {
        targetRow.price = item.updatePreview.newPrice;
        targetRow.mrp_price = item.updatePreview.newMrp;
        targetRow.stock = item.updatePreview.newStock;

        targetRow.originalRecord['price'] = String(item.updatePreview.newPrice);
        targetRow.originalRecord['mrp_price'] = String(item.updatePreview.newMrp);
        targetRow.originalRecord['stock'] = String(item.updatePreview.newStock);

        if (priceColIdx !== -1) {
          targetRow.rawColumns[priceColIdx] = String(item.updatePreview.newPrice);
          updatedRawRows[targetIdx][priceColIdx] = String(item.updatePreview.newPrice);
        }
        if (mrpColIdx !== -1) {
          targetRow.rawColumns[mrpColIdx] = String(item.updatePreview.newMrp);
          updatedRawRows[targetIdx][mrpColIdx] = String(item.updatePreview.newMrp);
        }
        if (stockColIdx !== -1) {
          targetRow.rawColumns[stockColIdx] = String(item.updatePreview.newStock);
          updatedRawRows[targetIdx][stockColIdx] = String(item.updatePreview.newStock);
        }
      }
    }
  }

  const matchedItems = items.filter((i) => i.status === 'matched');
  const ambiguousItems = items.filter((i) => i.status === 'ambiguous');
  const unmatchedItems = items.filter((i) => i.status === 'unmatched');

  const itemInconsistenciesFlat = items.flatMap((i) => i.inconsistencies);
  const allInconsistencies = [...itemInconsistenciesFlat, ...catalogueInconsistencies];

  const totalStockAdded = matchedItems.reduce(
    (sum, item) => sum + (item.updatePreview?.addedStockActive ?? 0),
    0
  );

  return {
    catalogueHeaders: parsedCatalogue.headers,
    originalCatalogue: parsedCatalogue.rows,
    updatedCatalogue,
    updatedRawRows,
    farmerRows: parsedFarmer.rows,
    items,
    matchedItems,
    ambiguousItems,
    unmatchedItems,
    catalogueInconsistencies,
    allInconsistencies,
    summary: {
      totalCatalogueRows: parsedCatalogue.rows.length,
      totalFarmerRows: parsedFarmer.rows.length,
      matchedCount: matchedItems.length,
      ambiguousCount: ambiguousItems.length,
      unmatchedCount: unmatchedItems.length,
      totalStockAdded,
      inconsistencyCount: allInconsistencies.length,
    },
  };
}

export function exportUpdatedCatalogueCSV(result: ReconciliationResult): string {
  return serializeCSV(result.catalogueHeaders, result.updatedRawRows);
}
