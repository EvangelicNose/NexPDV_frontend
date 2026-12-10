import { useMemo, useState } from 'react'
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { saleStatusLabels, type ReportSale } from '../../features/reports/reports.types'
import { paymentMethodLabels } from '../../features/sales/sales.types'
import { SaleActions, type SaleAction } from './SaleActions'

const emptySales: ReportSale[] = []

export function SalesTable({ sales, timezone, loading, failed, canCancel, onAction }: {
  sales?: ReportSale[]; timezone?: string; loading: boolean; failed: boolean; canCancel: boolean
  onAction: (action: SaleAction) => void
}) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }])
  const columns = useMemo<ColumnDef<ReportSale>[]>(() => [
    { accessorKey: 'sequence', header: 'Venda', cell: info => `#${info.getValue<number>()}` },
    { accessorKey: 'createdAt', header: 'Data e hora', cell: info => new Date(info.getValue<string>()).toLocaleString('pt-BR', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' }) },
    { accessorKey: 'operator', header: 'Operador' },
    { id: 'items', accessorFn: sale => sale.items.length, header: 'Itens' },
    { accessorKey: 'paymentMethods', header: 'Pagamento', enableSorting: false, cell: info => info.getValue<string[]>().map(method => paymentMethodLabels[method as keyof typeof paymentMethodLabels] ?? method).join(', ') || '—' },
    { accessorKey: 'status', header: 'Situação', cell: info => saleStatusLabels[info.getValue<string>()] ?? info.getValue<string>() },
    { id: 'total', accessorFn: sale => Number(sale.total), header: 'Total', cell: info => info.getValue<number>().toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) },
    { id: 'actions', header: () => <span className="sr-only">Ações</span>, enableSorting: false, cell: ({ row }) => <SaleActions sale={row.original} canCancel={canCancel} onAction={onAction}/> },
  ], [timezone, canCancel, onAction])
  const table = useReactTable({
    data: sales ?? emptySales, columns, state: { sorting }, onSortingChange: setSorting,
    getRowId: sale => sale.id, getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    // Refetching after a cancellation must not send the user back to the first page.
    autoResetPageIndex: false,
    initialState: { pagination: { pageSize: 10 } },
  })
  return <section className="report-card report-sales-table report-sales-history" aria-busy={loading}>
    <header className="report-card-header"><div><span>Pedidos, vendas e vendas rápidas</span><h2>Histórico de vendas</h2></div><strong>{sales?.length ?? 0} vendas</strong></header>
    <div className="report-table-scroll"><table>
      <caption className="sr-only">Vendas da unidade e do período selecionados</caption>
      <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id} scope="col" aria-sort={header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined}>
        {header.column.getCanSort() ? <button onClick={header.column.getToggleSortingHandler()}>{flexRender(header.column.columnDef.header, header.getContext())} <span aria-hidden="true">{header.column.getIsSorted() === 'asc' ? '↑' : header.column.getIsSorted() === 'desc' ? '↓' : '↕'}</span></button> : flexRender(header.column.columnDef.header, header.getContext())}
      </th>)}</tr>)}</thead>
      <tbody>{loading || failed || !sales?.length ? <tr><td colSpan={columns.length} className="report-table-empty">{loading ? 'Carregando vendas...' : failed ? 'Não foi possível carregar as vendas.' : 'Nenhuma venda no período selecionado.'}</td></tr> : table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody>
    </table></div>
    <footer className="report-table-pagination"><label>Vendas por página <select value={table.getState().pagination.pageSize} onChange={event => table.setPageSize(Number(event.target.value))}>{[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
      <span>Página {table.getState().pagination.pageIndex + 1} de {Math.max(table.getPageCount(), 1)}</span>
      <div><button onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage() || loading || failed}>Anterior</button><button onClick={() => table.nextPage()} disabled={!table.getCanNextPage() || loading || failed}>Próxima</button></div>
    </footer>
  </section>
}
