import * as XLSX from 'xlsx';
import {
  ReconciliationResult,
  exportUpdatedCatalogueCSV,
} from './reconciliationEngine';
import { serializeCSV } from './csvParser';

/**
 * Reads an uploaded File (.xlsx, .xls, or .csv) and returns its CSV string representation.
 */
export async function readSpreadsheetFileToCSV(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    return await file.text();
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', raw: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded Excel workbook contains no sheets.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_csv(worksheet);
}

/**
 * Triggers a browser file download from a Blob.
 */
function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Downloads the Updated Product Catalogue as an exact CSV file preserving all unmodified fields.
 */
export function downloadUpdatedCatalogueCSV(
  result: ReconciliationResult,
  filename = 'Updated_Product_Details.csv'
) {
  const csvContent = exportUpdatedCatalogueCSV(result);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

/**
 * Downloads the Updated Product Catalogue as an Excel (.xlsx) file preserving all columns.
 */
export function downloadUpdatedCatalogueXLSX(
  result: ReconciliationResult,
  filename = 'Updated_Product_Details.xlsx'
) {
  const aoa: (string | number)[][] = [
    result.catalogueHeaders,
    ...result.updatedRawRows.map((row) =>
      row.map((val, idx) => {
        const colName = result.catalogueHeaders[idx];
        if (
          colName === 'price' ||
          colName === 'mrp_price' ||
          colName === 'stock' ||
          colName === 'quantity'
        ) {
          const num = Number(val);
          return val !== '' && Number.isFinite(num) ? num : val;
        }
        return val;
      })
    ),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'Updated_Product_Details');
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename);
}

/**
 * Downloads a comprehensive 4-sheet Excel Reconciliation Workbook (.xlsx):
 * 1. Updated_Product_Catalogue (All 814 rows, preserving all 14 fields)
 * 2. Matched_Updates_Audit (Before vs After Sale Price, MRP, Stock Quantity)
 * 3. Ambiguous_Manual_Review (Flagged multi-variant / pack-mismatch items)
 * 4. Unmatched_Additional_Items (Separately reported new/unmatched products)
 */
export function downloadFullReconciliationWorkbookXLSX(
  result: ReconciliationResult,
  filename = 'Product_Reconciliation_Workbook.xlsx'
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Updated Product Catalogue
  const catalogueAOA: (string | number)[][] = [
    result.catalogueHeaders,
    ...result.updatedRawRows.map((row) =>
      row.map((val, idx) => {
        const colName = result.catalogueHeaders[idx];
        if (
          colName === 'price' ||
          colName === 'mrp_price' ||
          colName === 'stock' ||
          colName === 'quantity'
        ) {
          const num = Number(val);
          return val !== '' && Number.isFinite(num) ? num : val;
        }
        return val;
      })
    ),
  ];
  const wsCatalogue = XLSX.utils.aoa_to_sheet(catalogueAOA);
  XLSX.utils.book_append_sheet(wb, wsCatalogue, 'Updated_Product_Catalogue');

  // Sheet 2: Matched Updates Audit
  const matchedHeaders = [
    'Farmer Product Name',
    'Farmer Category',
    'Matched Product ID',
    'Item Code',
    'Catalogue Parent Name',
    'Catalogue Child Variant',
    'Catalogue Pack Size',
    'Old Sale Price',
    'New Sale Price',
    'Old MRP',
    'New MRP',
    'Old Stock Quantity',
    'Delivered Quantity Added',
    'New Stock Quantity',
    'Match Confidence (%)',
    'Resolution Type',
    'Matching Signals & Notes',
  ];
  const matchedRows = result.matchedItems.map((item) => [
    item.farmerRow.productName,
    item.farmerRow.productCategory,
    item.selectedCandidate?.product_id ?? '',
    item.selectedCandidate?.item_code ?? '',
    item.selectedCandidate?.parent_product_name.trim() ?? '',
    item.selectedCandidate?.child_product_name.trim() ?? '',
    `${item.selectedCandidate?.quantity ?? ''} ${item.selectedCandidate?.unit ?? ''}`,
    item.updatePreview?.oldPrice ?? '',
    item.updatePreview?.newPrice ?? '',
    item.updatePreview?.oldMrp ?? '',
    item.updatePreview?.newMrp ?? '',
    item.updatePreview?.oldStock ?? '',
    item.updatePreview?.addedStockActive ?? '',
    item.updatePreview?.newStock ?? '',
    item.selectedCandidate ? Math.round(item.selectedCandidate.totalConfidence * 100) : 0,
    item.manuallyResolved ? 'Manually Approved' : 'Automated Match',
    item.statusReason,
  ]);
  const wsMatched = XLSX.utils.aoa_to_sheet([matchedHeaders, ...matchedRows]);
  XLSX.utils.book_append_sheet(wb, wsMatched, 'Matched_Updates_Audit');

  // Sheet 3: Ambiguous Matches Flagged for Manual Review
  const ambiguousHeaders = [
    'Farmer Product Name',
    'Farmer Category',
    'Farmer Delivered Qnty',
    'Farmer Unit',
    'Farmer Pack Size',
    'Farmer Count of Pack',
    'Farmer Sale Price',
    'Farmer MRP',
    'Top Candidate Product ID',
    'Top Candidate Item Code',
    'Top Candidate Name & Variant',
    'Top Candidate Existing Price / MRP',
    'Alternate Candidate SKUs',
    'Ambiguity / Review Reason',
  ];
  const ambiguousRows = result.items
    .filter((i) => i.status === 'ambiguous' || i.autoStatus === 'ambiguous')
    .map((item) => [
      item.farmerRow.productName,
      item.farmerRow.productCategory,
      item.farmerRow.deliveredQuantity ?? '',
      item.farmerRow.unit,
      item.farmerRow.packSize ?? '',
      item.farmerRow.countOfPack ?? '',
      item.farmerRow.salePrice ?? '',
      item.farmerRow.mrp ?? '',
      item.selectedCandidate?.product_id ?? '',
      item.selectedCandidate?.item_code ?? '',
      item.selectedCandidate
        ? `${item.selectedCandidate.parent_product_name.trim()} (${item.selectedCandidate.child_product_name.trim()} - ${item.selectedCandidate.quantity}${item.selectedCandidate.unit})`
        : '',
      item.selectedCandidate
        ? `₹${item.selectedCandidate.existingPrice} / ₹${item.selectedCandidate.existingMrp}`
        : '',
      item.alternateCandidates
        .map(
          (c) =>
            `ID:${c.product_id} (${c.item_code}) ${c.parent_product_name.trim()} [${c.quantity}${c.unit} @ ₹${c.existingPrice}]`
        )
        .join(' | '),
      item.statusReason,
    ]);
  const wsAmbiguous = XLSX.utils.aoa_to_sheet([ambiguousHeaders, ...ambiguousRows]);
  XLSX.utils.book_append_sheet(wb, wsAmbiguous, 'Ambiguous_Manual_Review');

  // Sheet 4: Unmatched / Additional Products Report
  const unmatchedHeaders = [
    'Product Name',
    'Product Category',
    'Ordered Quantity',
    'Delivered Qnty',
    'Unit',
    'Cost Price',
    'Pack Size',
    'Count of Pack',
    'Sale Price',
    'MRP',
    'Report Status',
    'Rejected Partial Overlaps / Reason',
  ];
  const unmatchedRows = result.unmatchedItems.map((item) => [
    item.farmerRow.productName,
    item.farmerRow.productCategory,
    item.farmerRow.orderedQuantity ?? '',
    item.farmerRow.deliveredQuantity ?? '',
    item.farmerRow.unit,
    item.farmerRow.costPrice ?? '',
    item.farmerRow.packSize ?? '',
    item.farmerRow.countOfPack ?? '',
    item.farmerRow.salePrice ?? '',
    item.farmerRow.mrp ?? '',
    'Additional / Unmatched Product',
    item.rejectedCandidates.length > 0
      ? item.rejectedCandidates.map((r) => `${r.parent_product_name} (${r.reason})`).join('; ')
      : item.statusReason,
  ]);
  const wsUnmatched = XLSX.utils.aoa_to_sheet([unmatchedHeaders, ...unmatchedRows]);
  XLSX.utils.book_append_sheet(wb, wsUnmatched, 'Unmatched_Additional_Items');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename);
}

/**
 * Downloads a standalone CSV report of Unmatched / Additional Products.
 */
export function downloadUnmatchedProductsCSV(
  result: ReconciliationResult,
  filename = 'Unmatched_Additional_Products_Report.csv'
) {
  const headers = [
    'Product name',
    'Product Category',
    'Ordered Quantity',
    'Delivered Qnty',
    'Unit',
    'Cost Price',
    'Pack Size',
    'Count of Pack',
    'Sale Price',
    'MRP',
    'Classification',
    'Audit Notes',
  ];
  const rows = result.unmatchedItems.map((item) => [
    item.farmerRow.productName,
    item.farmerRow.productCategory,
    String(item.farmerRow.orderedQuantity ?? ''),
    String(item.farmerRow.deliveredQuantity ?? ''),
    item.farmerRow.unit,
    String(item.farmerRow.costPrice ?? ''),
    String(item.farmerRow.packSize ?? ''),
    String(item.farmerRow.countOfPack ?? ''),
    String(item.farmerRow.salePrice ?? ''),
    String(item.farmerRow.mrp ?? ''),
    'Unmatched / Additional Product',
    item.rejectedCandidates.length > 0
      ? `Rejected partial overlap: ${item.rejectedCandidates.map((r) => r.parent_product_name).join(', ')}`
      : item.statusReason,
  ]);
  const csv = serializeCSV(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}
