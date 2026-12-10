import { useState } from 'react'
import { useAuth } from '../../features/auth/auth-context'
import { CancelSaleModal } from '../../features/sales/CancelSaleModal'
import type { SaleAction } from './SaleActions'
import { SaleDetailsModal } from './SaleDetailsModal'
import { SalesTable } from './SalesTable'
import { useReportContext } from './report-context'

/** "Vendas" tab: history of every sale in the period, whether it came from an order or a quick sale. */
export function SalesReportPage() {
  const { session } = useAuth()
  const { data, loading, failed, filterKey } = useReportContext()
  const [open, setOpen] = useState<SaleAction | null>(null)
  const canCancel = session?.role === 'PLATFORM_ADMIN' || Boolean(session?.permissions?.includes('sale.refund'))
  const close = () => setOpen(null)
  return <>
    <SalesTable
      key={filterKey} sales={data?.salesList} timezone={data?.period.timezone} loading={loading} failed={failed} canCancel={canCancel} onAction={setOpen}
    />
    {open?.type === 'details' && <SaleDetailsModal sale={open.sale} timezone={data?.period.timezone} onClose={close}/>}
    {open?.type === 'cancel' && data && <CancelSaleModal saleId={open.sale.id} sequence={open.sale.sequence} establishmentId={data.establishment.id} onClose={close}/>}
  </>
}
