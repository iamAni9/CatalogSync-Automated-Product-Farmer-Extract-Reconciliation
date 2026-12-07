import React from 'react';
import {
  FileDown,
  RotateCcw,
} from 'lucide-react';
import { ReconciliationResult } from '../utils/reconciliationEngine';
import { downloadUnmatchedProductsCSV } from '../utils/excelHelper';

interface UnmatchedReportViewProps {
  result: ReconciliationResult;
  onResetManualResolution: (farmerRowIndex: number) => void;
}

export const UnmatchedReportView: React.FC<UnmatchedReportViewProps> = ({
  result,
  onResetManualResolution,
}) => {
  const { unmatchedItems } = result;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E8ECEA] rounded-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="p-4 sm:p-5 border-b border-[#E8ECEA] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#141715]">
              Unlisted &amp; Additional Products ({unmatchedItems.length})
            </h2>
            <p className="text-xs text-[#68706B] mt-0.5">
              Items from the Farmer Extract that do not exist in your store catalogue, reported separately for new product onboarding.
            </p>
          </div>

          <button
            type="button"
            onClick={() => downloadUnmatchedProductsCSV(result)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[#155E3D] text-white hover:bg-[#10492F] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export Unlisted CSV</span>
          </button>
        </div>

        {/* Mobile Stacked Cards (< 768px) */}
        <div className="md:hidden divide-y divide-[#E8ECEA]">
          {unmatchedItems.map((item) => {
            const f = item.farmerRow;
            return (
              <div key={f.rowIndex} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#141715]">{f.productName}</div>
                    <div className="text-xs text-[#68706B]">{f.productCategory}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FDECEB] text-[#A33A2C]">
                    Unlisted
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="p-2 rounded-xl bg-[#F8FAF9]">
                    <div className="text-[11px] text-[#68706B]">Delivered</div>
                    <div className="font-bold text-[#141715]">
                      {f.deliveredQuantity ?? '—'} {f.unit}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F8FAF9]">
                    <div className="text-[11px] text-[#68706B]">Sale Price</div>
                    <div className="font-bold text-[#141715]">₹{f.salePrice ?? '—'}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F8FAF9]">
                    <div className="text-[11px] text-[#68706B]">MRP</div>
                    <div className="font-bold text-[#141715]">₹{f.mrp ?? '—'}</div>
                  </div>
                </div>
                <div className="text-xs text-[#68706B]">
                  {item.rejectedCandidates.length > 0
                    ? `Skipped non-matching items: ${Array.from(
                        new Set(item.rejectedCandidates.map((r) => r.parent_product_name))
                      )
                        .slice(0, 2)
                        .join(', ')}.`
                    : 'No matching product in store catalogue.'}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#E8ECEA] text-xs font-semibold text-[#68706B]">
                <th className="py-3.5 pl-5 pr-3">Product Name</th>
                <th className="py-3.5 px-3">Category</th>
                <th className="py-3.5 px-3 text-right">Delivered Qty</th>
                <th className="py-3.5 px-3">Pack Details</th>
                <th className="py-3.5 px-3 text-right">Cost Price</th>
                <th className="py-3.5 px-3 text-right">Sale Price</th>
                <th className="py-3.5 px-3 text-right">MRP</th>
                <th className="py-3.5 pl-3 pr-5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECEA] text-sm">
              {unmatchedItems.map((item) => {
                const f = item.farmerRow;
                return (
                  <tr
                    key={f.rowIndex}
                    className="hover:bg-[#F8FAF9] transition-colors align-top"
                  >
                    <td className="py-4 pl-5 pr-3">
                      <div className="font-semibold text-[#141715]">{f.productName}</div>
                      <div className="text-xs text-[#68706B] mt-0.5">
                        Ordered: {f.orderedQuantity ?? '—'} {f.unit}
                      </div>
                    </td>

                    <td className="py-4 px-3 text-xs text-[#68706B]">
                      {f.productCategory}
                    </td>

                    <td className="py-4 px-3 text-right tabular-nums font-bold text-[#141715]">
                      {f.deliveredQuantity ?? '—'} {f.unit}
                    </td>

                    <td className="py-4 px-3 text-xs text-[#68706B] tabular-nums">
                      {f.countOfPack ?? '—'} × {f.packSize ?? '—'} {f.unit}
                    </td>

                    <td className="py-4 px-3 text-right tabular-nums text-xs text-[#68706B]">
                      ₹{f.costPrice ?? '—'}
                    </td>

                    <td className="py-4 px-3 text-right tabular-nums font-bold text-[#141715]">
                      ₹{f.salePrice ?? '—'}
                    </td>

                    <td className="py-4 px-3 text-right tabular-nums text-[#68706B]">
                      ₹{f.mrp ?? '—'}
                    </td>

                    <td className="py-4 pl-3 pr-5 max-w-md">
                      <div className="text-xs text-[#141715]">
                        {item.rejectedCandidates.length > 0
                          ? `Not in catalogue. Similar-sounding items (${Array.from(
                              new Set(item.rejectedCandidates.map((r) => r.parent_product_name))
                            )
                              .slice(0, 2)
                              .join(', ')}) were skipped because they are different product types.`
                          : 'No matching product found in your store catalogue.'}
                      </div>
                      {item.manuallyResolved && (
                        <button
                          type="button"
                          onClick={() => onResetManualResolution(f.rowIndex)}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#155E3D] underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore to Review
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
