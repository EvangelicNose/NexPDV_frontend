import { apiRequest, apiResponse } from '../../lib/api'
import type { ReportExport, ReportExportStatus, ReportFilters, ReportOverview } from './reports.types'

const queryOf = (input: ReportFilters) => new URLSearchParams({
  establishmentId: input.establishmentId,
  from: input.from,
  to: input.to,
  topProductsLimit: String(input.topProductsLimit ?? 10),
  ...(input.categoryId ? { categoryId: input.categoryId } : {}),
})

export const getReportOverview = (input: ReportFilters) =>
  apiRequest<ReportOverview>(`/v1/reports/overview?${queryOf(input)}`)

export const createReportExport = (input: ReportFilters) =>
  apiRequest<{ jobId: string; status: string }>('/v1/reports/exports', {
    method: 'POST',
    body: JSON.stringify(input),
  })

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Only readable cross-origin if the API lists Content-Disposition in Access-Control-Expose-Headers.
const fileNameOf = (response: Response) => {
  const header = response.headers.get('Content-Disposition') ?? ''
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1]
  if (encoded) return decodeURIComponent(encoded)
  return /filename="?([^";]+)"?/i.exec(header)?.[1]
}

export const getReportExport = async (jobId: string): Promise<ReportExport> => {
  const response = await apiResponse(`/v1/reports/exports/${encodeURIComponent(jobId)}`)
  if (response.headers.get('Content-Type')?.startsWith(XLSX_TYPE))
    return { jobId, status: 'completed', file: await response.blob(), fileName: fileNameOf(response) }
  return ((await response.json()) as { data: ReportExportStatus }).data
}
