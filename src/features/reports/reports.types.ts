export type ReportSaleItem = {
  id: string
  productId: string
  productVariantId: string | null
  name: string
  variantName: string | null
  quantity: string
  unitPrice: string
  additions: string
  discount: string
  total: string
  options: Array<{ optionId: string; name: string; unitPrice: string; quantity: number }> | null
}

export type ReportSale = {
  items: ReportSaleItem[]
  id: string
  sequence: number
  createdAt: string
  operator: string
  status: string
  paymentMethods: string[]
  total: string
}

export type ReportOverview = {
  categories: Array<{ id: string; name: string }>
  categoryId: string | null
  salesList: ReportSale[]
  period: { from: string; to: string; timezone: string }
  establishment: { id: string; name: string }
  sales: { count: number; gross: string; refunded: string; net: string; averageTicket: string }
  salesByPeriod: Array<{ date: string; count: number; gross: string; refunded: string; net: string }>
  salesByPaymentMethod: Array<{ method: string; count: number; amount: string }>
  topProducts: Array<{ productId: string; name: string; quantity: string; total: string }>
  salesByOperator: Array<{ userId: string; name: string; count: number; total: string }>
  salesByCashRegister: Array<{ cashRegisterId: string | null; name: string; count: number; gross: string; refunded: string; net: string }>
  cancellations: { count: number; total: string; items: Array<{ id: string; total: string; cancellationReason?: string | null; cancelledAt: string }> }
  cashDifferences: Array<{ sessionId: string; cashRegister: string; closedAt: string; expected: string; counted: string; difference: string }>
  lowStock: Array<{ stockItemId: string; product: string; variant?: string | null; quantity: string; minimumQuantity: string }>
  stockMovements: Array<{ type: string; count: number; quantity: string }>
}

export type ReportFilters = { establishmentId: string; from: string; to: string; categoryId?: string; topProductsLimit?: number }
export type ReportExportStatus = { jobId: string; status: string; error?: string }
/** While the job runs the API answers with its JSON status; once completed it sends the XLSX file. */
export type ReportExport = ReportExportStatus | { jobId: string; status: 'completed'; file: Blob; fileName?: string }

export const saleStatusLabels: Record<string, string> = { COMPLETED: 'Concluída', PARTIALLY_REFUNDED: 'Estornada parcialmente', REFUNDED: 'Estornada' }
