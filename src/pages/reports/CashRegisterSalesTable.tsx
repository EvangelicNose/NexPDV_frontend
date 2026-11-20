import { useMemo, useState } from 'react'
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import type { ReportOverview } from '../../features/reports/reports.types'

type RegisterSales = ReportOverview['salesByCashRegister'][number]
const emptyRows: RegisterSales[] = []
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function CashRegisterSalesTable({ rows, loading, failed }: { rows?: RegisterSales[]; loading: boolean; failed: boolean }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'net', desc: true }])
  const columns = useMemo<ColumnDef<RegisterSales>[]>(() => [
    { accessorKey: 'name', header: 'Caixa' },
    { accessorKey: 'count', header: 'Vendas' },
    { id: 'gross', accessorFn: row => Number(row.gross), header: 'Recebido', cell: info => money(info.getValue<number>()) },
    { id: 'refunded', accessorFn: row => Number(row.refunded), header: 'Estornos', cell: info => money(info.getValue<number>()) },
    { id: 'net', accessorFn: row => Number(row.net), header: 'Líquido', cell: info => money(info.getValue<number>()) },
  ], [])
  const table = useReactTable({
    data: rows ?? emptyRows, columns, state: { sorting }, onSortingChange: setSorting,
    getRowId: row => row.cashRegisterId ?? 'unassigned',
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
  })
  return <section className="report-card report-sales-table" aria-busy={loading}>
    <header className="report-card-header"><div><span>Recebimentos</span><h2>Vendas por caixa</h2></div></header>
    <p className="report-category-note">Valores após taxas, com estornos atribuídos ao caixa do pagamento original. Uma venda recebida em mais de um caixa é contada em cada um.</p>
    <div className="report-table-scroll"><table>
      <caption>Vendas por caixa da unidade e do período selecionados</caption>
      <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id} scope="col" aria-sort={header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined}>
        <button onClick={header.column.getToggleSortingHandler()}>{flexRender(header.column.columnDef.header, header.getContext())} <span aria-hidden="true">{header.column.getIsSorted() === 'asc' ? '↑' : header.column.getIsSorted() === 'desc' ? '↓' : '↕'}</span></button>
      </th>)}</tr>)}</thead>
      <tbody>{loading || failed || !rows?.length ? <tr><td colSpan={columns.length} className="report-table-empty">{loading ? 'Carregando vendas por caixa...' : failed ? 'Não foi possível carregar as vendas por caixa.' : 'Nenhuma venda no período selecionado.'}</td></tr> : table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody>
    </table></div>
  </section>
}
