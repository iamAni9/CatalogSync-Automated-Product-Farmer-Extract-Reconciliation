import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ReconciliationResult,
  ReconciliationItem,
  StockAdditionMode,
} from '../utils/reconciliationEngine';

interface MatchedUpdatesViewProps {
  result: ReconciliationResult;
  stockMode: StockAdditionMode;
  onChangeStockMode: (mode: StockAdditionMode) => void;
  onNavigateTab: (
    tab: 'matched' | 'ambiguous' | 'unmatched' | 'catalogue' | 'sandbox'
  ) => void;
}

export const MatchedUpdatesView: React.FC<MatchedUpdatesViewProps> = ({
  result,
  stockMode,
  onChangeStockMode,
  onNavigateTab,
}) => {
  const [statusFilter, setStatusFilter] = useState<'matched_only' | 'all_farmer'>(
    'matched_only'
  );
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [showDataNotes, setShowDataNotes] = useState<boolean>(false);

  const displayedItems: ReconciliationItem[] =
    statusFilter === 'matched_only' ? result.matchedItems : result.items;

  return (
    <div className="space-y-5">
      {/* Main Table Card (Donezo rounded-2xl style) */}
      <div className="bg-white border border-[#E8ECEA] rounded-2xl overflow-hidden">
        {/* Card Header & Controls */}
        <div className="p-4 sm:p-5 border-b border-[#E8ECEA] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#141715]">
              Price &amp; Stock Updates
            </h2>
            <p className="text-xs text-[#68706B] mt-0.5">
              Sale Price and MRP are overwritten with latest extract values; delivered quantity is added to stock.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Show Updated vs All Extract Items */}
            <div
              className="inline-flex items-center p-1 bg-[#F4F6F5] rounded-full"
              role="group"
              aria-label="Filter items"
            >
              <button
                type="button"
                onClick={() => setStatusFilter('matched_only')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  statusFilter === 'matched_only'
                    ? 'bg-[#155E3D] text-white shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                Updated ({result.matchedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all_farmer')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  statusFilter === 'all_farmer'
                    ? 'bg-[#155E3D] text-white shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                All Extract Rows ({result.items.length})
              </button>
            </div>

            {/* Stock Rule Pill Switcher */}
            <div
              className="inline-flex items-center p-1 bg-[#F4F6F5] rounded-full"
              role="group"
              aria-label="How to add stock"
            >
              <span className="px-2.5 text-xs font-medium text-[#68706B]">Stock:</span>
              <button
                type="button"
                onClick={() => onChangeStockMode('delivered_quantity')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  stockMode === 'delivered_quantity'
                    ? 'bg-white text-[#141715] shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                +Delivered Qty
              </button>
              <button
                type="button"
                onClick={() => onChangeStockMode('count_of_pack')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  stockMode === 'count_of_pack'
                    ? 'bg-white text-[#141715] shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                +Pack Count
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Stacked Card List (< 768px) */}
        <div className="md:hidden divide-y divide-[#E8ECEA]">
          {displayedItems.map((item) => {
            const f = item.farmerRow;
            const c = item.selectedCandidate;
            const u = item.updatePreview;
            return (
              <div key={f.rowIndex} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#141715]">{f.productName}</div>
                    <div className="text-xs text-[#68706B] mt-0.5">
                      {f.productCategory} · Delivered: {f.deliveredQuantity} {f.unit}
                    </div>
                  </div>
                  {item.status === 'matched' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E7F5EE] text-[#156B44] shrink-0">
                      {item.manuallyResolved ? 'Approved' : 'Updated'}
                    </span>
                  )}
                  {item.status === 'ambiguous' && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('ambiguous')}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF4E6] text-[#9A5B13] shrink-0"
                    >
                      Needs Review →
                    </button>
                  )}
                  {item.status === 'unmatched' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FDECEB] text-[#A33A2C] shrink-0">
                      Unlisted
                    </span>
                  )}
                </div>

                {c && (
                  <div className="text-xs text-[#68706B] bg-[#F4F6F5] rounded-xl p-2.5">
                    Matched: <strong className="text-[#141715]">{c.parent_product_name.trim()}</strong> ({c.quantity} {c.unit}) · #{c.item_code}
                  </div>
                )}

                {u && item.status === 'matched' && (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                    <div className="p-2.5 rounded-xl border border-[#E8ECEA]">
                      <div className="text-[11px] text-[#68706B]">Sale Price</div>
                      <div className="font-bold text-[#141715] mt-0.5">
                        {u.oldPrice !== u.newPrice ? (
                          <>
                            <span className="text-[#8C948F] line-through font-normal mr-1">
                              ₹{u.oldPrice}
                            </span>
                            <span className="text-[#156B44]">₹{u.newPrice}</span>
                          </>
                        ) : (
                          `₹${u.newPrice}`
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl border border-[#E8ECEA]">
                      <div className="text-[11px] text-[#68706B]">MRP</div>
                      <div className="font-bold text-[#141715] mt-0.5">
                        {u.oldMrp !== u.newMrp ? (
                          <>
                            <span className="text-[#8C948F] line-through font-normal mr-1">
                              ₹{u.oldMrp}
                            </span>
                            <span className="text-[#156B44]">₹{u.newMrp}</span>
                          </>
                        ) : (
                          `₹${u.newMrp}`
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl border border-[#E8ECEA]">
                      <div className="text-[11px] text-[#68706B]">Stock</div>
                      <div className="font-bold text-[#141715] mt-0.5">
                        <span className="text-[#8C948F] font-normal">{u.oldStock}</span>{' '}
                        <span className="text-[#156B44]">+{u.addedStockActive}</span> → {u.newStock}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E8ECEA] bg-[#F8FAF9] text-xs font-semibold text-[#68706B]">
                <th className="py-3.5 pl-5 pr-4">Farmer Extract Item</th>
                <th className="py-3.5 px-4">Matched Catalogue Product</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Sale Price</th>
                <th className="py-3.5 px-4 text-right">MRP</th>
                <th className="py-3.5 px-4 text-right">Stock Quantity</th>
                <th className="py-3.5 pl-4 pr-5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECEA] text-sm">
              {displayedItems.map((item) => {
                const f = item.farmerRow;
                const c = item.selectedCandidate;
                const u = item.updatePreview;
                const isExpanded = expandedRow === f.rowIndex;

                return (
                  <React.Fragment key={f.rowIndex}>
                    <tr className="hover:bg-[#F8FAF9] transition-colors">
                      {/* Farmer Item */}
                      <td className="py-4 pl-5 pr-4 align-top">
                        <div className="font-semibold text-[#141715]">{f.productName}</div>
                        <div className="text-xs text-[#68706B] mt-0.5 tabular-nums">
                          {f.productCategory} · Delivered: <strong className="text-[#141715]">{f.deliveredQuantity} {f.unit}</strong>
                          {f.countOfPack && f.packSize
                            ? ` (${f.countOfPack} × ${f.packSize} ${f.unit})`
                            : ''}
                        </div>
                      </td>

                      {/* Matched Product */}
                      <td className="py-4 px-4 align-top">
                        {c ? (
                          <div>
                            <div className="font-medium text-[#141715]">
                              {c.parent_product_name.trim()}
                            </div>
                            <div className="text-xs text-[#68706B] mt-0.5 tabular-nums">
                              Pack: <strong className="text-[#141715]">{c.quantity} {c.unit}</strong>
                              {c.child_product_name.trim() && c.child_product_name.trim() !== '-'
                                ? ` (${c.child_product_name.trim()})`
                                : ''}{' '}
                              · SKU #{c.item_code}
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-[#68706B]">
                            Not in store catalogue — listed in Unlisted Items
                          </div>
                        )}
                      </td>

                      {/* Status Badge (Donezo soft badge style) */}
                      <td className="py-4 px-4 align-top">
                        {item.status === 'matched' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E7F5EE] text-[#156B44]">
                            {item.manuallyResolved ? 'Approved' : 'Updated'}
                          </span>
                        )}

                        {item.status === 'ambiguous' && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab('ambiguous')}
                            className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FEF4E6] text-[#9A5B13] hover:bg-[#FCE8C9] cursor-pointer"
                          >
                            Needs Review →
                          </button>
                        )}

                        {item.status === 'unmatched' && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab('unmatched')}
                            className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FDECEB] text-[#A33A2C] hover:bg-[#FBD9D7] cursor-pointer"
                          >
                            Unlisted
                          </button>
                        )}
                      </td>

                      {/* Sale Price */}
                      <td className="py-4 px-4 align-top text-right tabular-nums">
                        {u && item.status === 'matched' ? (
                          <div>
                            <div className="flex items-center justify-end gap-1.5">
                              {u.oldPrice !== u.newPrice ? (
                                <>
                                  <span className="text-[#8C948F] line-through text-xs">
                                    ₹{u.oldPrice}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#8C948F]" />
                                  <span className="font-bold text-[#156B44]">
                                    ₹{u.newPrice}
                                  </span>
                                </>
                              ) : (
                                <span className="font-semibold text-[#141715]">₹{u.newPrice}</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#68706B] mt-0.5">
                              {u.priceDelta === 0
                                ? 'No change'
                                : u.priceDelta > 0
                                  ? `+₹${u.priceDelta}`
                                  : `-₹${Math.abs(u.priceDelta)}`}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8C948F]">₹{f.salePrice ?? '—'}</span>
                        )}
                      </td>

                      {/* MRP */}
                      <td className="py-4 px-4 align-top text-right tabular-nums">
                        {u && item.status === 'matched' ? (
                          <div>
                            <div className="flex items-center justify-end gap-1.5">
                              {u.oldMrp !== u.newMrp ? (
                                <>
                                  <span className="text-[#8C948F] line-through text-xs">
                                    ₹{u.oldMrp}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#8C948F]" />
                                  <span className="font-bold text-[#156B44]">
                                    ₹{u.newMrp}
                                  </span>
                                </>
                              ) : (
                                <span className="font-semibold text-[#141715]">₹{u.newMrp}</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#68706B] mt-0.5">
                              {u.mrpDelta === 0
                                ? 'No change'
                                : u.mrpDelta > 0
                                  ? `+₹${u.mrpDelta}`
                                  : `-₹${Math.abs(u.mrpDelta)}`}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[#8C948F]">₹{f.mrp ?? '—'}</span>
                        )}
                      </td>

                      {/* Stock Quantity */}
                      <td className="py-4 px-4 align-top text-right tabular-nums">
                        {u && item.status === 'matched' ? (
                          <div>
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="text-[#68706B] text-xs">{u.oldStock}</span>
                              <span className="text-[#156B44] text-xs font-bold">
                                +{u.addedStockActive}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#8C948F]" />
                              <span className="font-bold text-[#141715]">
                                {u.newStock}
                              </span>
                            </div>
                            {u.addedStockDelivered !== u.addedStockPacks && (
                              <div className="text-[11px] text-[#9A5B13] mt-0.5">
                                {stockMode === 'delivered_quantity'
                                  ? `${u.addedStockPacks} packs of ${f.packSize} ${f.unit}`
                                  : `Delivered: ${u.addedStockDelivered} ${f.unit}`}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#8C948F]">
                            +{f.deliveredQuantity ?? 0} {f.unit}
                          </span>
                        )}
                      </td>

                      {/* Details Drawer Trigger */}
                      <td className="py-4 pl-4 pr-5 align-top text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRow(isExpanded ? null : f.rowIndex)
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E8ECEA] text-xs font-medium text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5] cursor-pointer"
                        >
                          <span>{isExpanded ? 'Hide' : 'Why'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#F8FAF9]">
                        <td colSpan={7} className="px-6 py-4 border-t border-[#E8ECEA]">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                            <div className="space-y-1.5">
                              <div className="font-semibold text-[#141715]">
                                How this product was matched
                              </div>
                              <p className="text-[#68706B] leading-relaxed">
                                {item.statusReason}
                              </p>
                              {c && (
                                <p className="text-[#68706B] font-mono text-[11px] pt-1">
                                  Product ID: {c.product_id} · SKU: {c.item_code} · Confidence: {Math.round(c.totalConfidence * 100)}%
                                </p>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <div className="font-semibold text-[#141715]">
                                Data checks &amp; field preservation
                              </div>
                              {item.inconsistencies.length > 0 ? (
                                <ul className="space-y-1.5 text-[#68706B]">
                                  {item.inconsistencies.map((inc) => (
                                    <li key={inc.id} className="leading-relaxed">
                                      <strong className="text-[#141715]">{inc.title}:</strong>{' '}
                                      {inc.description}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-[#68706B]">
                                  All units and pricing fields are consistent. Non-target fields are preserved untouched.
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Data Checks Card */}
      <div className="bg-white border border-[#E8ECEA] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDataNotes((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F8FAF9] transition-colors cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[#141715]">
              Automated Data Checks ({result.allInconsistencies.length} notes)
            </span>
            <span className="text-xs text-[#68706B]">
              — delivery shortfalls, pack conversions, and non-standard IDs handled safely
            </span>
          </div>
          <span className="text-xs font-semibold text-[#155E3D] flex items-center gap-1 shrink-0">
            {showDataNotes ? 'Hide' : 'View'}
            {showDataNotes ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {showDataNotes && (
          <div className="px-5 pb-5 pt-2 border-t border-[#E8ECEA] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {result.allInconsistencies.map((issue) => (
              <div
                key={issue.id}
                className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#E8ECEA] space-y-1"
              >
                <div className="font-semibold text-[#141715]">{issue.title}</div>
                <p className="text-[#68706B] leading-relaxed">{issue.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
