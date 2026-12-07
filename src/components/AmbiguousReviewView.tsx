import React, { useState } from 'react';
import {
  RotateCcw,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import {
  ReconciliationResult,
  ManualResolutionMap,
  MatchCandidate,
} from '../utils/reconciliationEngine';

interface AmbiguousReviewViewProps {
  result: ReconciliationResult;
  manualResolutions: ManualResolutionMap;
  onResolveItem: (
    farmerRowIndex: number,
    action: 'approve' | 'reject' | 'reset',
    candidateRowIndex?: number
  ) => void;
}

export const AmbiguousReviewView: React.FC<AmbiguousReviewViewProps> = ({
  result,
  manualResolutions,
  onResolveItem,
}) => {
  const reviewableItems = result.items
    .filter(
      (item) =>
        item.autoStatus === 'ambiguous' ||
        item.status === 'ambiguous' ||
        item.hasMultiVariantParent
    )
    .sort((a, b) => {
      const aPriority = a.status === 'ambiguous' ? 0 : a.autoStatus === 'ambiguous' ? 1 : 2;
      const bPriority = b.status === 'ambiguous' ? 0 : b.autoStatus === 'ambiguous' ? 1 : 2;
      return aPriority - bPriority;
    });

  const [selectedCandidateMap, setSelectedCandidateMap] = useState<
    Record<number, number>
  >({});

  if (reviewableItems.length === 0) {
    return (
      <div className="bg-white border border-[#E8ECEA] rounded-2xl p-8 text-center space-y-2">
        <CheckCircle2 className="w-8 h-8 text-[#156B44] mx-auto" />
        <div className="text-base font-bold text-[#141715]">
          No Ambiguous Items Found
        </div>
        <p className="text-xs text-[#68706B]">
          All products in the current Farmer Extract were cleanly resolved without variant conflicts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E8ECEA] rounded-2xl p-5">
        <h2 className="text-base sm:text-lg font-bold text-[#141715]">
          Multi-Variant &amp; Ambiguous Match Review
        </h2>
        <p className="text-xs sm:text-sm text-[#68706B] mt-1">
          When a catalogue product has multiple size variants or pack sizes that differ from the Farmer Extract, select the target SKU below or mark it as a separate unlisted item.
        </p>
      </div>

      {reviewableItems.map((item) => {
        const f = item.farmerRow;
        const allCandidates: MatchCandidate[] = [
          ...(item.selectedCandidate ? [item.selectedCandidate] : []),
          ...item.alternateCandidates,
        ];
        const uniqueCandidates = Array.from(
          new Map(allCandidates.map((c) => [c.catalogueRowIndex, c])).values()
        );

        const activeCandidateIdx =
          selectedCandidateMap[f.rowIndex] ??
          item.selectedCandidate?.catalogueRowIndex ??
          uniqueCandidates[0]?.catalogueRowIndex;

        const chosenCandidate =
          uniqueCandidates.find((c) => c.catalogueRowIndex === activeCandidateIdx) ??
          uniqueCandidates[0];

        const currentResolution = manualResolutions[f.rowIndex];

        return (
          <div
            key={f.rowIndex}
            className="bg-white border border-[#E8ECEA] rounded-2xl overflow-hidden"
          >
            {/* Header Bar */}
            <div className="p-4 sm:p-5 border-b border-[#E8ECEA] bg-[#F8FAF9] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-base sm:text-lg font-bold text-[#141715]">
                    {f.productName}
                  </h3>
                  {item.status === 'ambiguous' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF4E6] text-[#9A5B13]">
                      Needs Decision
                    </span>
                  )}
                  {item.status === 'matched' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E7F5EE] text-[#156B44]">
                      {item.manuallyResolved
                        ? 'Approved by You'
                        : `Auto-Matched (${chosenCandidate?.quantity ?? ''} ${chosenCandidate?.unit ?? ''})`}
                    </span>
                  )}
                  {item.status === 'unmatched' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FDECEB] text-[#A33A2C]">
                      Moved to Unlisted
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[#68706B]">
                  Farmer delivered{' '}
                  <strong className="text-[#141715]">
                    {f.deliveredQuantity} {f.unit}
                  </strong>{' '}
                  (Pack Size: <strong className="text-[#141715]">{f.packSize} {f.unit}</strong>
                  {f.normalizedPackGrams ? ` / ${f.normalizedPackGrams} gm` : ''} · Count:{' '}
                  {f.countOfPack ?? '—'}) · Sale Price:{' '}
                  <strong className="text-[#141715]">₹{f.salePrice}</strong> · MRP:{' '}
                  <strong className="text-[#141715]">₹{f.mrp}</strong>
                </p>
              </div>

              {/* Donezo Pill Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {chosenCandidate && (
                  <button
                    type="button"
                    onClick={() =>
                      onResolveItem(
                        f.rowIndex,
                        'approve',
                        chosenCandidate.catalogueRowIndex
                      )
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#155E3D] hover:bg-[#10492F] rounded-full transition-colors cursor-pointer"
                  >
                    Approve {chosenCandidate.quantity} {chosenCandidate.unit} (#{chosenCandidate.item_code})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onResolveItem(f.rowIndex, 'reject')}
                  className="px-4 py-2 text-xs font-semibold text-[#A33A2C] bg-[#FDECEB] hover:bg-[#FBD9D7] rounded-full transition-colors cursor-pointer"
                >
                  Skip as Unlisted
                </button>

                {currentResolution && (
                  <button
                    type="button"
                    onClick={() => onResolveItem(f.rowIndex, 'reset')}
                    className="px-3.5 py-2 text-xs font-semibold text-[#68706B] bg-white hover:bg-[#F4F6F5] border border-[#E8ECEA] rounded-full transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Reason Banner */}
            <div className="px-4 sm:px-5 py-3 bg-[#FEF7EC] border-b border-[#E8ECEA] text-xs text-[#7A460A]">
              <strong>Review Note:</strong> {item.statusReason}
            </div>

            {/* Candidate Variants Selector */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="text-xs font-semibold text-[#68706B]">
                Select a store catalogue variant below ({uniqueCandidates.length} option{uniqueCandidates.length === 1 ? '' : 's'}):
              </div>

              <div className="overflow-x-auto border border-[#E8ECEA] rounded-xl">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#F8FAF9] border-b border-[#E8ECEA] text-xs font-semibold text-[#68706B]">
                      <th className="py-2.5 pl-4 pr-2">Pick</th>
                      <th className="py-2.5 px-3">Catalogue Product</th>
                      <th className="py-2.5 px-3">Store Pack Size</th>
                      <th className="py-2.5 px-3 text-right">Sale Price</th>
                      <th className="py-2.5 px-3 text-right">MRP</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECEA]">
                    {uniqueCandidates.map((cand) => {
                      const isSelected =
                        cand.catalogueRowIndex === chosenCandidate?.catalogueRowIndex;
                      return (
                        <tr
                          key={cand.catalogueRowIndex}
                          onClick={() =>
                            setSelectedCandidateMap((prev) => ({
                              ...prev,
                              [f.rowIndex]: cand.catalogueRowIndex,
                            }))
                          }
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#E7F5EE]/65' : 'hover:bg-[#F8FAF9]'
                          }`}
                        >
                          <td className="py-3.5 pl-4 pr-2">
                            <input
                              type="radio"
                              name={`candidate-select-${f.rowIndex}`}
                              aria-label={`Select ${cand.parent_product_name.trim()} ${cand.quantity} ${cand.unit}`}
                              checked={isSelected}
                              onChange={() =>
                                setSelectedCandidateMap((prev) => ({
                                  ...prev,
                                  [f.rowIndex]: cand.catalogueRowIndex,
                                }))
                              }
                              className="h-4 w-4 accent-[#155E3D]"
                            />
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-[#141715]">
                              {cand.parent_product_name.trim()}
                            </div>
                            <div className="text-xs text-[#68706B]">
                              SKU #{cand.item_code} · ID: {cand.product_id}
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-[#141715]">
                              {cand.quantity} {cand.unit}{' '}
                              {cand.child_product_name.trim() && cand.child_product_name.trim() !== '-'
                                ? `(${cand.child_product_name.trim()})`
                                : ''}
                            </div>
                            <div
                              className={`text-xs ${
                                cand.packScore >= 0.95
                                  ? 'text-[#156B44] font-medium'
                                  : 'text-[#9A5B13]'
                              }`}
                            >
                              {cand.packScore >= 0.95
                                ? `Matches farmer pack (${f.packSize} ${f.unit})`
                                : `Differs from farmer pack (${f.packSize} ${f.unit})`}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="text-[#8C948F] line-through text-xs">
                                ₹{cand.existingPrice}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#8C948F]" />
                              <span className="font-bold text-[#141715]">
                                ₹{f.salePrice}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="text-[#8C948F] line-through text-xs">
                                ₹{cand.existingMrp}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#8C948F]" />
                              <span className="font-bold text-[#141715]">
                                ₹{f.mrp}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 pr-4 text-right tabular-nums font-semibold text-[#141715]">
                            {cand.existingStock}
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
      })}
    </div>
  );
};
