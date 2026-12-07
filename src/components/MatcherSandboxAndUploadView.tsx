import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  RotateCcw,
  Trash2,
  Check,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ReconciliationResult,
  computeProductNameMatch,
} from '../utils/reconciliationEngine';
import { readSpreadsheetFileToCSV } from '../utils/excelHelper';

interface MatcherSandboxAndUploadViewProps {
  result: ReconciliationResult;
  catalogueFileName: string;
  farmerFileName: string;
  hasCatalogueFile: boolean;
  hasFarmerFile: boolean;
  onUploadCatalogue: (csvText: string, fileName: string) => void;
  onUploadFarmerExtract: (csvText: string, fileName: string) => void;
  onDeleteCatalogueFile: () => void;
  onDeleteFarmerFile: () => void;
  onClearAllFiles: () => void;
  onResetToDefaultFiles: () => void;
}

export const MatcherSandboxAndUploadView: React.FC<MatcherSandboxAndUploadViewProps> = ({
  result,
  catalogueFileName,
  farmerFileName,
  hasCatalogueFile,
  hasFarmerFile,
  onUploadCatalogue,
  onUploadFarmerExtract,
  onDeleteCatalogueFile,
  onDeleteFarmerFile,
  onClearAllFiles,
  onResetToDefaultFiles,
}) => {
  const catalogueInputRef = useRef<HTMLInputElement | null>(null);
  const farmerInputRef = useRef<HTMLInputElement | null>(null);

  // Dynamically seed example chips from the currently loaded Farmer Extract rows
  const dynamicExampleQueries = useMemo(() => {
    const fromFarmer = result.farmerRows
      .slice(0, 4)
      .map((r) => ({ label: r.productName, query: r.productName }));
    return [
      ...fromFarmer,
      { label: 'Spinach Fresh (Synonym)', query: 'Spinach Fresh' },
      { label: 'Banana Raw Curry (Word Order)', query: 'Banana Raw Curry' },
    ];
  }, [result.farmerRows]);

  const [testProductName, setTestProductName] = useState(
    result.farmerRows[0]?.productName ?? 'Spinach Fresh'
  );
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleCatalogueFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const csvText = await readSpreadsheetFileToCSV(file);
      onUploadCatalogue(csvText, file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not read Product Catalogue file.'
      );
    } finally {
      if (catalogueInputRef.current) {
        catalogueInputRef.current.value = '';
      }
    }
  };

  const handleFarmerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const csvText = await readSpreadsheetFileToCSV(file);
      onUploadFarmerExtract(csvText, file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not read Farmer Extract file.'
      );
    } finally {
      if (farmerInputRef.current) {
        farmerInputRef.current.value = '';
      }
    }
  };

  const handleRemoveCatalogue = () => {
    setUploadError(null);
    if (catalogueInputRef.current) {
      catalogueInputRef.current.value = '';
    }
    onDeleteCatalogueFile();
  };

  const handleRemoveFarmer = () => {
    setUploadError(null);
    if (farmerInputRef.current) {
      farmerInputRef.current.value = '';
    }
    onDeleteFarmerFile();
  };

  const handleClearBoth = () => {
    setUploadError(null);
    if (catalogueInputRef.current) {
      catalogueInputRef.current.value = '';
    }
    if (farmerInputRef.current) {
      farmerInputRef.current.value = '';
    }
    onClearAllFiles();
  };

  const matches = useMemo(() => {
    const query = testProductName.trim();
    if (!query || result.originalCatalogue.length === 0) return [];

    const list: {
      product_id: string;
      item_code: string;
      parent_product_name: string;
      child_product_name: string;
      quantity: number;
      unit: string;
      price: number;
      mrp_price: number;
      score: number;
      signals: string[];
    }[] = [];

    for (const cRow of result.originalCatalogue) {
      const evalRes = computeProductNameMatch(query, cRow.parent_product_name);
      if (evalRes.isParentheticalOnlyMatch || evalRes.isProcessedMismatch) {
        continue;
      }
      if (evalRes.score >= 0.5) {
        list.push({
          product_id: cRow.product_id,
          item_code: cRow.item_code,
          parent_product_name: cRow.parent_product_name.trim(),
          child_product_name: cRow.child_product_name.trim(),
          quantity: cRow.quantity,
          unit: cRow.unit,
          price: cRow.price,
          mrp_price: cRow.mrp_price,
          score: evalRes.score,
          signals: evalRes.signals,
        });
      }
    }

    list.sort((a, b) => b.score - a.score);
    return list.slice(0, 5);
  }, [testProductName, result.originalCatalogue]);

  return (
    <div className="space-y-5">
      {/* 2-Step File Upload Card */}
      <div className="bg-white border border-[#E8ECEA] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E8ECEA] pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#141715]">
              Import Excel or CSV Spreadsheets
            </h2>
            <p className="text-xs text-[#68706B] mt-0.5">
              Upload any Product Catalogue (.xlsx / .csv) and Farmer Extract (.xlsx / .csv) to run automated reconciliation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(hasCatalogueFile || hasFarmerFile) && (
              <button
                type="button"
                onClick={handleClearBoth}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-[#F5C2BE] bg-[#FDECEB] text-[#A33A2C] hover:bg-[#FBD9D7] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Uploaded Files
              </button>
            )}
            <button
              type="button"
              onClick={onResetToDefaultFiles}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border border-[#E8ECEA] bg-white text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Sample Files
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="p-3.5 rounded-xl bg-[#FDECEB] border border-[#F5C2BE] text-xs text-[#A33A2C]">
            {uploadError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Step 1: Product Catalogue */}
          <div
            className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              hasCatalogueFile
                ? 'bg-[#F8FAF9] border border-[#E8ECEA]'
                : 'bg-[#F8FAF9]/60 border border-dashed border-[#C7D0CA]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-[#68706B]">
                Step 1 · Product Catalogue
              </div>
              {hasCatalogueFile ? (
                <>
                  <div className="text-sm font-bold text-[#141715] flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-[#155E3D] shrink-0" />
                    <span className="truncate">{catalogueFileName}</span>
                  </div>
                  <div className="text-xs text-[#68706B]">
                    {result.summary.totalCatalogueRows} products loaded
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-[#68706B]">
                    No file uploaded
                  </div>
                  <div className="text-xs text-[#8C948F]">
                    Upload your Product Details .xlsx or .csv
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasCatalogueFile && (
                <button
                  type="button"
                  onClick={handleRemoveCatalogue}
                  title="Delete Product Catalogue file"
                  aria-label="Delete Product Catalogue file"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold border border-[#F5C2BE] bg-white text-[#A33A2C] hover:bg-[#FDECEB] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#155E3D] text-white hover:bg-[#10492F] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{hasCatalogueFile ? 'Change File' : 'Choose File'}</span>
                <input
                  ref={catalogueInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleCatalogueFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Step 2: Farmer Extract */}
          <div
            className={`p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              hasFarmerFile
                ? 'bg-[#F8FAF9] border border-[#E8ECEA]'
                : 'bg-[#F8FAF9]/60 border border-dashed border-[#C7D0CA]'
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-[#68706B]">
                Step 2 · Farmer Extract
              </div>
              {hasFarmerFile ? (
                <>
                  <div className="text-sm font-bold text-[#141715] flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-[#155E3D] shrink-0" />
                    <span className="truncate">{farmerFileName}</span>
                  </div>
                  <div className="text-xs text-[#68706B]">
                    {result.summary.totalFarmerRows} delivery items loaded
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-[#68706B]">
                    No file uploaded
                  </div>
                  <div className="text-xs text-[#8C948F]">
                    Upload your Farmer Extract .xlsx or .csv
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasFarmerFile && (
                <button
                  type="button"
                  onClick={handleRemoveFarmer}
                  title="Delete Farmer Extract file"
                  aria-label="Delete Farmer Extract file"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold border border-[#F5C2BE] bg-white text-[#A33A2C] hover:bg-[#FDECEB] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#155E3D] text-white hover:bg-[#10492F] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{hasFarmerFile ? 'Change File' : 'Choose File'}</span>
                <input
                  ref={farmerInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFarmerFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Product Name Matcher Test Card */}
      <div className="bg-white border border-[#E8ECEA] rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#141715]">
            Test Intelligent Product Name Matching
          </h2>
          <p className="text-xs text-[#68706B] mt-0.5">
            Type any product name to test how spelling variations, synonyms, or different word sequences match against your loaded catalogue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#68706B]">Quick test:</span>
          {dynamicExampleQueries.map((ex) => (
            <button
              key={ex.query}
              type="button"
              onClick={() => setTestProductName(ex.query)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                testProductName === ex.query
                  ? 'bg-[#155E3D] text-white'
                  : 'bg-[#F4F6F5] text-[#141715] hover:bg-[#E8ECEA]'
              }`}
            >
              {ex.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
          <div className="lg:col-span-1 space-y-2">
            <label className="block text-xs font-semibold text-[#68706B]">
              Product name to test:
            </label>
            <input
              type="text"
              value={testProductName}
              onChange={(e) => setTestProductName(e.target.value)}
              placeholder="Enter a product name..."
              className="w-full px-4 py-2.5 text-sm bg-[#F8FAF9] border border-[#E8ECEA] rounded-xl text-[#141715] font-medium focus:outline-none focus:border-[#155E3D]"
            />
          </div>

          <div className="lg:col-span-2">
            <div className="text-xs font-semibold text-[#68706B] mb-2">
              Matched catalogue items ({matches.length}):
            </div>
            {!hasCatalogueFile ? (
              <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E8ECEA] text-xs text-[#68706B]">
                Please upload a <strong className="text-[#141715]">Product Catalogue</strong> file above to test product name matching.
              </div>
            ) : matches.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FAF9] border border-[#E8ECEA] text-xs text-[#68706B]">
                No matching catalogue product found — this item will be reported under{' '}
                <strong className="text-[#141715]">Unlisted Items</strong>.
              </div>
            ) : (
              <div className="divide-y divide-[#E8ECEA] border border-[#E8ECEA] rounded-xl overflow-hidden">
                {matches.map((m, idx) => (
                  <div
                    key={`${m.product_id}-${m.item_code}-${idx}`}
                    className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#156B44] shrink-0" />
                        <span className="font-bold text-[#141715]">
                          {m.parent_product_name}
                        </span>
                        <span className="text-xs text-[#68706B]">
                          ({m.quantity} {m.unit})
                        </span>
                      </div>
                      <div className="text-xs text-[#68706B] mt-0.5 pl-6">
                        Price: ₹{m.price} · MRP: ₹{m.mrp_price} · SKU #{m.item_code}
                      </div>
                    </div>
                    <span className="self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E7F5EE] text-[#156B44] shrink-0">
                      {Math.round(m.score * 100)}% match
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
