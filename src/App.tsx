/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Download,
  Upload,
  ArrowUpRight,
  LayoutGrid,
  AlertCircle,
  PackagePlus,
  Table2,
  FolderUp,
  FileSpreadsheet,
  Menu,
  X,
  ArrowRight,
} from 'lucide-react';
import {
  runReconciliation,
  StockAdditionMode,
  ManualResolutionMap,
} from './utils/reconciliationEngine';
import {
  downloadUpdatedCatalogueCSV,
  downloadUpdatedCatalogueXLSX,
  downloadFullReconciliationWorkbookXLSX,
  downloadUnmatchedProductsCSV,
} from './utils/excelHelper';
import { MatchedUpdatesView } from './components/MatchedUpdatesView';
import { AmbiguousReviewView } from './components/AmbiguousReviewView';
import { UnmatchedReportView } from './components/UnmatchedReportView';
import { CatalogueExplorerView } from './components/CatalogueExplorerView';
import { MatcherSandboxAndUploadView } from './components/MatcherSandboxAndUploadView';

export type ActiveTab = 'matched' | 'ambiguous' | 'unmatched' | 'catalogue' | 'sandbox';

const DEFAULT_CATALOGUE_URL = '/assets/aistudio/Product_Details_XL_12fb588e.csv';
const DEFAULT_FARMER_URL = '/assets/aistudio/Farmer_Extract_XL_3a92975d.csv';

export default function App() {
  const [catalogueCSV, setCatalogueCSV] = useState<string>('');
  const [farmerCSV, setFarmerCSV] = useState<string>('');
  const [catalogueFileName, setCatalogueFileName] = useState<string>('Product Details XL.csv');
  const [farmerFileName, setFarmerFileName] = useState<string>('Farmer Extract XL.csv');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('matched');
  const [stockMode, setStockMode] = useState<StockAdditionMode>('delivered_quantity');
  const [manualResolutions, setManualResolutions] = useState<ManualResolutionMap>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const loadDefaultAssignmentFiles = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [catRes, farmRes] = await Promise.all([
        fetch(DEFAULT_CATALOGUE_URL),
        fetch(DEFAULT_FARMER_URL),
      ]);
      if (!catRes.ok || !farmRes.ok) {
        throw new Error('Could not load the Product Catalogue or Farmer Extract files.');
      }
      const [catText, farmText] = await Promise.all([catRes.text(), farmRes.text()]);
      setCatalogueCSV(catText);
      setFarmerCSV(farmText);
      setCatalogueFileName('Product Details XL.csv');
      setFarmerFileName('Farmer Extract XL.csv');
      setManualResolutions({});
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load initial spreadsheet files.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDefaultAssignmentFiles();
  }, [loadDefaultAssignmentFiles]);

  const reconciliationResult = useMemo(() => {
    // When both files are present, run full reconciliation.
    // When one or both files are deleted by the user, return a clean state preserving whichever file is still loaded.
    if (catalogueCSV && farmerCSV) {
      return runReconciliation(catalogueCSV, farmerCSV, {
        stockMode,
        manualResolutions,
      });
    }
    const base = runReconciliation(catalogueCSV, '', {
      stockMode,
      manualResolutions,
    });
    if (farmerCSV && !catalogueCSV) {
      const farmerOnly = runReconciliation('', farmerCSV, {
        stockMode,
        manualResolutions,
      });
      return {
        ...base,
        farmerRows: farmerOnly.farmerRows,
        summary: {
          ...base.summary,
          totalFarmerRows: farmerOnly.farmerRows.length,
        },
      };
    }
    return base;
  }, [catalogueCSV, farmerCSV, stockMode, manualResolutions]);

  const handleResolveItem = (
    farmerRowIndex: number,
    action: 'approve' | 'reject' | 'reset',
    candidateRowIndex?: number
  ) => {
    setManualResolutions((prev) => {
      const next = { ...prev };
      if (action === 'reset') {
        delete next[farmerRowIndex];
      } else {
        next[farmerRowIndex] = { action, candidateRowIndex };
      }
      return next;
    });
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F5] text-[#141715] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E8ECEA] rounded-2xl p-8 max-w-md w-full text-center space-y-2 shadow-2xs">
          <div className="text-base font-semibold text-[#141715]">
            Loading Catalogue &amp; Farmer Extract...
          </div>
          <p className="text-sm text-[#68706B]">
            Matching delivered products and calculating price and stock updates.
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !reconciliationResult) {
    return (
      <div className="min-h-screen bg-[#F4F6F5] text-[#141715] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E8ECEA] rounded-2xl p-8 max-w-md w-full space-y-4 shadow-2xs">
          <div className="text-base font-semibold text-[#A33A2C]">Could not open files</div>
          <p className="text-sm text-[#68706B]">{loadError ?? 'No data found.'}</p>
          <button
            type="button"
            onClick={loadDefaultAssignmentFiles}
            className="px-5 py-2.5 rounded-full text-sm font-medium bg-[#155E3D] text-white hover:bg-[#10492F] cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const { summary, ambiguousItems } = reconciliationResult;
  const pendingProductNames = ambiguousItems
    .map((item) => item.farmerRow.productName)
    .join(', ');

  const menuItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'matched', label: 'Updated Products', icon: LayoutGrid },
    {
      id: 'ambiguous',
      label: 'Needs Review',
      icon: AlertCircle,
      badge: summary.ambiguousCount > 0 ? summary.ambiguousCount : undefined,
    },
    { id: 'unmatched', label: 'Unlisted Items', icon: PackagePlus },
    { id: 'catalogue', label: 'Full Catalogue', icon: Table2 },
    { id: 'sandbox', label: 'Import & Test', icon: FolderUp },
  ];

  const kpiCards: {
    id: ActiveTab;
    title: string;
    count: number;
    tag: string;
  }[] = [
    {
      id: 'matched',
      title: 'Updated Products',
      count: summary.matchedCount,
      tag: `+${summary.totalStockAdded} stock added`,
    },
    {
      id: 'ambiguous',
      title: 'Needs Review',
      count: summary.ambiguousCount,
      tag: summary.ambiguousCount > 0 ? 'Pending manual check' : 'All items resolved',
    },
    {
      id: 'unmatched',
      title: 'Unlisted Items',
      count: summary.unmatchedCount,
      tag: summary.unmatchedCount > 0 ? 'Not in store catalogue' : 'No unlisted items',
    },
    {
      id: 'catalogue',
      title: 'Full Catalogue',
      count: summary.totalCatalogueRows,
      tag: 'All fields preserved',
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between py-6 px-4">
      <div className="space-y-8">
        {/* Brand Logo (Donezo Style) */}
        <div className="flex items-center justify-between px-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#155E3D] flex items-center justify-center text-white shadow-xs">
              <div className="w-4 h-4 rounded-full border-2 border-white flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-white" />
              </div>
            </div>
            <span className="text-xl font-bold tracking-tight text-[#141715]">
              CatalogSync
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#68706B] hover:bg-[#F4F6F5] cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu */}
        <div className="space-y-1.5">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8C948F]">
            Menu
          </div>
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'font-semibold text-[#141715] bg-[#F4F6F5]'
                    : 'font-medium text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5]/60'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-1.5 bg-[#155E3D] rounded-r-full"
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? 'text-[#155E3D]' : 'text-[#8C948F]'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#155E3D] text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Downloads Section */}
        <div className="space-y-1.5 pt-2">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8C948F]">
            Exports
          </div>
          <button
            type="button"
            onClick={() => downloadUpdatedCatalogueCSV(reconciliationResult)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5]/60 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#8C948F]" />
            <span>Updated Product CSV (.csv)</span>
          </button>
          <button
            type="button"
            onClick={() => downloadUnmatchedProductsCSV(reconciliationResult)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5]/60 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#8C948F]" />
            <span>Unlisted Items Report (.csv)</span>
          </button>
        </div>
      </div>

      {/* Bottom Emerald Export Card (Donezo Bottom-Left Card Style) */}
      <div className="mt-6 rounded-2xl bg-gradient-to-br from-[#0F3F29] via-[#145537] to-[#1D734B] p-4 text-white space-y-3">
        <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
          <FileSpreadsheet className="w-4 h-4 text-white" />
        </div>
        <div>
          <div className="text-sm font-semibold leading-snug">
            Full 4-Sheet Audit Workbook
          </div>
          <p className="text-[11px] text-white/75 mt-0.5">
            Includes Catalogue, Updates, Review &amp; Unlisted sheets
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadFullReconciliationWorkbookXLSX(reconciliationResult)}
          className="w-full py-2 px-3 rounded-full bg-white text-[#124E32] hover:bg-[#F4F6F5] text-xs font-semibold transition-colors cursor-pointer"
        >
          Download Workbook
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#141715] flex flex-col lg:flex-row lg:p-4 lg:gap-4">
      {/* Mobile Header Bar (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-[#E8ECEA] px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-1 rounded-lg text-[#141715] hover:bg-[#F4F6F5] cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-full bg-[#155E3D] flex items-center justify-center text-white">
            <div className="w-3 h-3 rounded-full border-2 border-white" />
          </div>
          <span className="font-bold text-base text-[#141715]">CatalogSync</span>
        </div>

        <span className="text-xs font-medium text-[#68706B] tabular-nums">
          {summary.matchedCount} updated · {summary.ambiguousCount} review
        </span>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white h-full shadow-xl overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white rounded-2xl border border-[#E8ECEA]">
        {sidebarContent}
      </aside>

      {/* Main Dashboard Container */}
      <main className="flex-1 min-w-0 bg-white/60 lg:bg-white lg:rounded-2xl lg:border lg:border-[#E8ECEA] p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
        {/* Donezo Dashboard Header Row (No Search Bar) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
          <div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[#141715]">
              Catalogue Reconciliation
            </h1>
            <p className="text-xs sm:text-sm text-[#68706B] mt-1">
              {catalogueCSV && farmerCSV ? (
                <>
                  Syncing <span className="font-medium text-[#141715]">{farmerFileName}</span> (
                  {summary.totalFarmerRows} items) with{' '}
                  <span className="font-medium text-[#141715]">{catalogueFileName}</span> (
                  {summary.totalCatalogueRows} SKUs).
                </>
              ) : (
                <>
                  Upload both a <span className="font-medium text-[#141715]">Product Catalogue</span>{' '}
                  and a <span className="font-medium text-[#141715]">Farmer Extract</span> in Import
                  &amp; Test to run reconciliation.
                </>
              )}
            </p>
          </div>

          {/* Signature Donezo Pill Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => downloadUpdatedCatalogueXLSX(reconciliationResult)}
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-[#155E3D] text-white hover:bg-[#10492F] transition-colors shadow-2xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sandbox')}
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white border border-[#155E3D]/35 text-[#141715] hover:bg-[#F4F6F5] transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#155E3D]" />
              <span>Import Data</span>
            </button>
          </div>
        </div>

        {/* 4 Donezo KPI Cards (2x2 on mobile, 4 columns on desktop) */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {kpiCards.map((card) => {
            const isSelected = activeTab === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveTab(card.id)}
                className={`group text-left rounded-2xl p-3.5 sm:p-5 transition-all cursor-pointer flex flex-col justify-between min-h-[116px] sm:min-h-[148px] ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#124E32] to-[#1E7A4E] text-white shadow-sm'
                    : 'bg-white text-[#141715] border border-[#E8ECEA] hover:border-[#155E3D]/40'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-1.5">
                  <span
                    className={`text-xs sm:text-sm font-semibold truncate ${
                      isSelected ? 'text-white/95' : 'text-[#141715]'
                    }`}
                  >
                    {card.title}
                  </span>
                  <span
                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                      isSelected
                        ? 'bg-white text-[#124E32]'
                        : 'border border-[#D5DDD8] text-[#141715]'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                </div>

                <div className="my-1 sm:my-2">
                  <span className="text-2xl sm:text-4xl font-bold tabular-nums tracking-tight">
                    {card.count}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs truncate">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSelected ? 'bg-[#7CE5B1]' : 'bg-[#155E3D]'
                    }`}
                  />
                  <span
                    className={`truncate ${
                      isSelected ? 'text-[#B5F2D3] font-medium' : 'text-[#156B44] font-medium'
                    }`}
                  >
                    {card.tag}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Pending Decision Banner (Derived 100% from uploaded file state, zero hardcoded names) */}
        {summary.ambiguousCount > 0 && activeTab === 'matched' && (
          <div className="bg-[#FEF7EC] border border-[#F2DEC0] rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#7A460A]">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#9A5B13] mt-0.5 sm:mt-0" />
              <span>
                <strong>
                  {summary.ambiguousCount}{' '}
                  {summary.ambiguousCount === 1 ? 'product needs' : 'products need'} manual review:
                </strong>{' '}
                <span className="font-medium">{pendingProductNames}</span> — pack size or pricing
                differs from existing catalogue variants.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('ambiguous')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#9A5B13] text-white hover:bg-[#7A460A] whitespace-nowrap self-start sm:self-auto shrink-0 cursor-pointer"
            >
              <span>Review Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View Content */}
        {activeTab === 'matched' && (
          <MatchedUpdatesView
            result={reconciliationResult}
            stockMode={stockMode}
            onChangeStockMode={setStockMode}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'ambiguous' && (
          <AmbiguousReviewView
            result={reconciliationResult}
            manualResolutions={manualResolutions}
            onResolveItem={handleResolveItem}
          />
        )}

        {activeTab === 'unmatched' && (
          <UnmatchedReportView
            result={reconciliationResult}
            onResetManualResolution={(idx) => handleResolveItem(idx, 'reset')}
          />
        )}

        {activeTab === 'catalogue' && (
          <CatalogueExplorerView result={reconciliationResult} />
        )}

        {activeTab === 'sandbox' && (
          <MatcherSandboxAndUploadView
            result={reconciliationResult}
            catalogueFileName={catalogueFileName}
            farmerFileName={farmerFileName}
            hasCatalogueFile={Boolean(catalogueCSV)}
            hasFarmerFile={Boolean(farmerCSV)}
            onUploadCatalogue={(csv, name) => {
              setCatalogueCSV(csv);
              setCatalogueFileName(name);
              setManualResolutions({});
            }}
            onUploadFarmerExtract={(csv, name) => {
              setFarmerCSV(csv);
              setFarmerFileName(name);
              setManualResolutions({});
            }}
            onDeleteCatalogueFile={() => {
              setCatalogueCSV('');
              setCatalogueFileName('');
              setManualResolutions({});
            }}
            onDeleteFarmerFile={() => {
              setFarmerCSV('');
              setFarmerFileName('');
              setManualResolutions({});
            }}
            onClearAllFiles={() => {
              setCatalogueCSV('');
              setCatalogueFileName('');
              setFarmerCSV('');
              setFarmerFileName('');
              setManualResolutions({});
            }}
            onResetToDefaultFiles={loadDefaultAssignmentFiles}
          />
        )}
      </main>
    </div>
  );
}
