import { useOutletContext } from 'react-router-dom'
import type { ReportOverview } from '../../features/reports/reports.types'

/** What the reports shell hands to its tabs. `filterKey` changes whenever the applied filters do. */
export type ReportContext = { data?: ReportOverview; loading: boolean; failed: boolean; filterKey: string }

export const useReportContext = () => useOutletContext<ReportContext>()
