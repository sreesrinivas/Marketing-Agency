import {
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { EmptyState } from "../common/CommonPanels";

export const DATA_TABLE_FEATURES = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
  },
});

export type TableColumnDef<TData extends RowData> = ColumnDef<
  typeof DATA_TABLE_FEATURES,
  TData,
  unknown
>;

interface DataTableProps<TData extends RowData> {
  data: TData[];
  columns: TableColumnDef<TData>[];
  pageSize?: number;
  onRowClick?: (row: TData) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  onResetFilters?: () => void;
}

export function DataTable<TData extends RowData>({
  data,
  columns,
  pageSize = 10,
  onRowClick,
  emptyTitle = "No matching records",
  emptyDescription = "Adjust your search query or filters to view results.",
  onResetFilters,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize,
  });

  useEffect(() => {
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  }, [data.length]);

  const table = useTable({
    features: DATA_TABLE_FEATURES,
    data,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={onResetFilters ? "Clear Filters" : undefined}
        onAction={onResetFilters}
      />
    );
  }

  const pageIndex = pagination.pageIndex;
  const pageCount = Math.max(1, table.getPageCount());
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const startRow = safePageIndex * pagination.pageSize + 1;
  const endRow = Math.min((safePageIndex + 1) * pagination.pageSize, data.length);

  return (
    <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#64748B]"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="size-3 text-[#94A3B8]" aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.target !== e.currentTarget && (e.target as HTMLElement).closest("button,a,input,select")) {
                          return;
                        }
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(row.original);
                        }
                      }
                    : undefined
                }
                className={
                  onRowClick
                    ? "cursor-pointer hover:bg-[#F8FAFC] focus-visible:bg-[#EFF6FF]/60 focus-visible:outline-none"
                    : "hover:bg-[#F8FAFC]/60"
                }
              >
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3 text-sm text-[#0F172A]">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#64748B]">
          <span className="tabular-nums">
            Showing {startRow}–{endRow} of {data.length}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Prev
            </Button>
            <span className="tabular-nums">
              Page {safePageIndex + 1} of {pageCount}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              Next
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
