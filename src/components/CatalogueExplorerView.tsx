import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { ReconciliationResult } from '../utils/reconciliationEngine';

interface CatalogueExplorerViewProps {
  result: ReconciliationResult;
}

type CatalogueFilter = 'all' | 'modified';

export const CatalogueExplorerView: React.FC<CatalogueExplorerViewProps> = ({ result }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<CatalogueFilter>('modified');
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllColumns, setShowAllColumns] = useState(false);
  const pageSize = 25;

  const modifiedRowMap = useMemo(() => {
    const map = new Map<number, (typeof result.matchedItems)[number]>();
    for (const item of result.matchedItems) {
      if (item.selectedCandidate) {
        map.set(item.selectedCandidate.catalogueRowIndex, item);
      }
    }
    return map;
  }, [result.matchedItems]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return result.updatedCatalogue.filter((row) => {
      const isModified = modifiedRowMap.has(row.rowIndex);
      if (filterMode === 'modified' && !isModified) return false;

      if (!q) return true;
      return (
        row.parent_product_name.toLowerCase().includes(q) ||
        row.child_product_name.toLowerCase().includes(q) ||
        row.product_id.toLowerCase().includes(q) ||
        row.item_code.toLowerCase().includes(q) ||
        row.Category.toLowerCase().includes(q) ||
        row['Sub-category'].toLowerCase().includes(q)
      );
    });
  }, [result.updatedCatalogue, modifiedRowMap, filterMode, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleFilterChange = (mode: CatalogueFilter) => {
    setFilterMode(mode);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E8ECEA] rounded-2xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#E8ECEA] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-[#F4F6F5] rounded-full">
              <button
                type="button"
                onClick={() => handleFilterChange('modified')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  filterMode === 'modified'
                    ? 'bg-[#155E3D] text-white shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                Updated Only ({modifiedRowMap.size})
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-[#155E3D] text-white shadow-2xs'
                    : 'text-[#68706B] hover:text-[#141715]'
                }`}
              >
                All Products ({result.updatedCatalogue.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAllColumns((v) => !v)}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[#E8ECEA] text-[#68706B] hover:text-[#141715] hover:bg-[#F4F6F5] cursor-pointer"
            >
              {showAllColumns ? 'Compact Columns' : 'All 14 Excel Columns'}
            </button>
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-[#8C948F] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter catalogue rows..."
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-[#F8FAF9] border border-[#E8ECEA] rounded-full text-[#141715] placeholder:text-[#8C948F] focus:outline-none focus:border-[#155E3D]"
            />
          </div>
        </div>

        {/* Catalogue Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#E8ECEA] text-xs font-semibold text-[#68706B]">
                <th className="py-3.5 pl-5 pr-3">Product Name</th>
                <th className="py-3.5 px-3">Pack Size / Variant</th>
                <th className="py-3.5 px-3">Category</th>
                <th className="py-3.5 px-3 text-right">Sale Price</th>
                <th className="py-3.5 px-3 text-right">MRP</th>
                <th className="py-3.5 px-3 text-right">Stock</th>
                {showAllColumns && (
                  <>
                    <th className="py-3.5 px-2">product_id</th>
                    <th className="py-3.5 px-2">item_code</th>
                    <th className="py-3.5 px-2">type</th>
                    <th className="py-3.5 px-2">Brand</th>
                    <th className="py-3.5 pl-2 pr-5">Status</th>
                  </>
                )}
                {!showAllColumns && <th className="py-3.5 pl-3 pr-5 text-right">SKU Code</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECEA] text-sm">
              {paginatedRows.map((row) => {
                const modItem = modifiedRowMap.get(row.rowIndex);
                const origRow = result.originalCatalogue[row.rowIndex];
                const isModified = Boolean(modItem);

                return (
                  <tr
                    key={row.rowIndex}
                    className={`transition-colors ${
                      isModified ? 'bg-[#E7F5EE]/45 hover:bg-[#E7F5EE]/75' : 'hover:bg-[#F8FAF9]'
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-3 font-semibold text-[#141715]">
                      <div className="flex items-center gap-2">
                        {isModified && (
                          <Check className="w-4 h-4 text-[#156B44] shrink-0" />
                        )}
                        <span>{row.parent_product_name}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-xs text-[#68706B]">
                      {row.quantity} {row.unit}
                      {row.child_product_name && row.child_product_name !== '-'
                        ? ` (${row.child_product_name})`
                        : ''}
                    </td>

                    <td className="py-3.5 px-3 text-xs text-[#68706B]">
                      {row['Sub-category'] || row.Category}
                    </td>

                    {/* Sale Price */}
                    <td className="py-3.5 px-3 text-right tabular-nums">
                      {isModified && origRow.price !== row.price ? (
                        <div>
                          <span className="text-[#8C948F] line-through text-xs mr-1.5">
                            ₹{origRow.price}
                          </span>
                          <span className="font-bold text-[#156B44]">₹{row.price}</span>
                        </div>
                      ) : (
                        <span className="font-semibold text-[#141715]">₹{row.price}</span>
                      )}
                    </td>

                    {/* MRP */}
                    <td className="py-3.5 px-3 text-right tabular-nums">
                      {isModified && origRow.mrp_price !== row.mrp_price ? (
                        <div>
                          <span className="text-[#8C948F] line-through text-xs mr-1.5">
                            ₹{origRow.mrp_price}
                          </span>
                          <span className="font-bold text-[#156B44]">₹{row.mrp_price}</span>
                        </div>
                      ) : (
                        <span className="text-[#68706B]">₹{row.mrp_price}</span>
                      )}
                    </td>

                    {/* Stock */}
                    <td className="py-3.5 px-3 text-right tabular-nums">
                      {isModified ? (
                        <div>
                          <span className="text-[#8C948F] text-xs mr-1">{origRow.stock} →</span>
                          <span className="text-[#156B44] font-bold">{row.stock}</span>
                        </div>
                      ) : (
                        <span className="text-[#141715]">{row.stock}</span>
                      )}
                    </td>

                    {showAllColumns ? (
                      <>
                        <td className="py-3.5 px-2 font-mono text-xs text-[#68706B]">
                          {row.product_id}
                        </td>
                        <td className="py-3.5 px-2 font-mono text-xs text-[#68706B]">
                          {row.item_code}
                        </td>
                        <td className="py-3.5 px-2 text-xs text-[#68706B]">{row.type}</td>
                        <td className="py-3.5 px-2 text-xs text-[#68706B]">{row.Brand}</td>
                        <td className="py-3.5 pl-2 pr-5 text-xs text-[#68706B]">{row.Status}</td>
                      </>
                    ) : (
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs text-[#68706B]">
                        #{row.item_code}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 bg-[#F8FAF9] border-t border-[#E8ECEA] flex items-center justify-between text-xs text-[#68706B]">
          <div>
            Showing {filteredRows.length} rows · Page{' '}
            <span className="font-semibold text-[#141715]">{safePage}</span> of{' '}
            <span className="font-semibold text-[#141715]">{totalPages}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E8ECEA] bg-white text-[#141715] hover:bg-[#F4F6F5] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E8ECEA] bg-white text-[#141715] hover:bg-[#F4F6F5] disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
