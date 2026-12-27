import { useMemo } from "react";
import { getCoreRowModel, getPaginationRowModel, useReactTable } from "@tanstack/react-table";

const coreRowModel = getCoreRowModel();
const paginationRowModel = getPaginationRowModel();

export function useScreenerTable(data, columnKeys, page, pageSize) {
  const columns = useMemo(() => columnKeys.map((key) => ({ id: key, accessorFn: (row) => row[key] })), [columnKeys]);
  const effectivePageSize = pageSize || Math.max(data.length, 1);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(data.length / effectivePageSize)));
  const table = useReactTable({
    data,
    columns,
    state: { pagination: { pageIndex: currentPage - 1, pageSize: effectivePageSize } },
    getCoreRowModel: coreRowModel,
    getPaginationRowModel: paginationRowModel,
    autoResetPageIndex: false,
  });
  return { currentPage, pageCount: Math.max(1, table.getPageCount()), rows: table.getRowModel().rows };
}
