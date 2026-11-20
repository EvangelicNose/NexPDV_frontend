import { useMemo, useState } from 'react'
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import type { ReportSale } from '../../features/reports/reports.types'
import { paymentMethodLabels } from '../../features/sales/sales.types'

const emptySales: ReportSale[] = []
const money = (value: string) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const statusLabels: Record<string, string> = { COMPLETED: 'Concluída', PARTIALLY_REFUNDED: 'Estornada parcialmente', REFUNDED: 'Estornada' }

export function SalesTable({ sales, timezone, loading, failed }: { sales?: ReportSale[]; timezone?: string; loading: boolean; failed: boolean }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }])
  const columns = useMemo<ColumnDef<ReportSale>[]>(() => [
    { accessorKey: 'sequence', header: 'Venda', cell: info => `#${info.getValue<number>()}` },
    { accessorKey: 'createdAt', header: 'Data e hora', cell: info => new Date(info.getValue<string>()).toLocaleString('pt-BR', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' }) },
    { accessorKey: 'operator', header: 'Operador' },
    { id: 'items', header: 'Itens', enableSorting: false, cell: ({ row }) => {
      const items = row.original.items ?? []
      return items.length ? <details className="report-sale-items"><summary aria-label={`Ver ${items.length} itens da venda #${row.original.sequence}`}>{items.length} {items.length === 1 ? 'item' : 'itens'}</summary><ul>{items.map(item => <li key={item.id}>
        <strong>{item.name}{item.variantName ? ` · ${item.variantName}` : ''}</strong>
        <span>{Number(item.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} × {money(item.unitPrice)}</span>
        {Number(item.additions) !== 0 && <span>Adicionais: {money(item.additions)}</span>}
        {Number(item.discount) !== 0 && <span>Desconto: {money(item.discount)}</span>}
        <b>Total: {money(item.total)}</b>
      </li>)}</ul></details> : <span>Sem itens</span>
    } },
    { accessorKey: 'paymentMethods', header: 'Pagamento', enableSorting: false, cell: info => info.getValue<string[]>().map(method => paymentMethodLabels[method as keyof typeof paymentMethodLabels] ?? method).join(', ') || '—' },
    { accessorKey: 'status', header: 'Situação', cell: info => statusLabels[info.getValue<string>()] ?? info.getValue<string>() },
    { id: 'total', accessorFn: sale => Number(sale.total), header: 'Total', cell: info => info.getValue<number>().toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) },
  ], [timezone])
  const table = useReactTable({
    data: sales ?? emptySales, columns, state: { sorting }, onSortingChange: setSorting,
    getRowId: sale => sale.id, getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  })
  return <section className="report-card report-sales-table" aria-busy={loading}>
    <header className="report-card-header"><div><span>Detalhamento</span><h2>Vendas do período</h2></div><strong>{sales?.length ?? 0} vendas</strong></header>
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
