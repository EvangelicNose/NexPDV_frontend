import { useMutation, useQuery } from '@tanstack/react-query'
import { BarChart3, CalendarDays, Download, RefreshCw, ShoppingBag } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ModuleTabs } from '../../components/layout/ModuleHeader'
import { useAuth } from '../../features/auth/auth-context'
import { createReportExport, getReportExport, getReportOverview } from '../../features/reports/reports.api'
import { ApiError } from '../../lib/api'
import { queryRoots } from '../../lib/query-keys'
import type { ReportContext } from './report-context'

const tabs = [
  { to: '/relatorios', label: 'Geral', icon: BarChart3, end: true },
  { to: '/relatorios/vendas', label: 'Vendas', icon: ShoppingBag },
]

const localIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const initialPeriod = () => { const to = new Date(); const from = new Date(); from.setDate(to.getDate() - 29); return { from: localIso(from), to: localIso(to) } }

/** Shared shell of the reports tabs: heading, export, filters and the overview query. */
export function ReportsPage() {
  const { session, currentEstablishment, switchEstablishment } = useAuth()
  const [draft, setDraft] = useState(initialPeriod)
  const [period, setPeriod] = useState(initialPeriod)
  const establishmentId = currentEstablishment?.id ?? ''
  const [categoryId, setCategoryId] = useState('')
  const filters = useMemo(() => ({ establishmentId, ...period, categoryId: categoryId || undefined, topProductsLimit: 10 }), [establishmentId, period, categoryId])
  const report = useQuery({ queryKey: [queryRoots.reportsOverview, filters], queryFn: () => getReportOverview(filters), enabled: Boolean(establishmentId) })
  const [jobId, setJobId] = useState('')
  const exportMutation = useMutation({ mutationFn: () => createReportExport(filters), onMutate: () => setJobId(''), onSuccess: result => setJobId(result.jobId) })
  const exportJob = useQuery({ queryKey: ['report-export', jobId], queryFn: () => getReportExport(jobId), enabled: Boolean(jobId), retry: false, refetchInterval: query => query.state.status === 'error' || ['completed', 'failed'].includes(query.state.data?.status ?? '') ? false : 1200 })
  useEffect(() => {
    const job = exportJob.data
    if (!job || !('file' in job)) return
    const url = URL.createObjectURL(job.file); const anchor = document.createElement('a')
    anchor.href = url; anchor.download = job.fileName ?? `relatorio-${period.from}-${period.to}.xlsx`; anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    setJobId('')
  }, [exportJob.data, period])
  const applyPreset = (days: number) => { const to = new Date(); const from = new Date(); from.setDate(to.getDate() - days + 1); const next = { from: localIso(from), to: localIso(to) }; setDraft(next); setPeriod(next) }
  const data = report.data
  const exporting = exportMutation.isPending || Boolean(jobId && !exportJob.isError && exportJob.data?.status !== 'failed')
  return <div className="reports-page page-enter">
    {(exportMutation.isError || exportJob.isError) && <div className="notice error-notice" role="alert"><div><strong>Não foi possível exportar o relatório</strong><span>{(exportMutation.error ?? exportJob.error)?.message ?? 'Tente novamente em instantes.'}</span></div><button onClick={() => { exportMutation.reset(); setJobId('') }}>Fechar</button></div>}
    <div className="reports-heading"><div><span className="eyebrow">Inteligência operacional</span><h1>Relatórios</h1><p>Analise vendas, recebimentos e a saúde da operação.</p></div><button className="report-export-button" onClick={() => exportMutation.mutate()} disabled={!establishmentId || exporting}>{exporting ? <RefreshCw size={17} className="spin"/> : <Download size={17}/>} {exporting ? 'Preparando arquivo...' : 'Exportar relatório'}</button></div>
    <ModuleTabs tabs={tabs} label="Áreas de relatórios"/>
    <section className="report-filter-panel"><div className="report-presets"><span><CalendarDays size={16}/> Período</span>{[7, 30, 90].map(days => <button key={days} onClick={() => applyPreset(days)} className={differenceInDays(period.from, period.to) === days ? 'active' : ''}>{days} dias</button>)}</div><label><span>Unidade</span><select value={establishmentId} onChange={event => switchEstablishment(event.target.value)}>{session?.establishments.map(unit => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label><label className="report-category-filter"><span>Categorias</span><select value={categoryId} onChange={event => setCategoryId(event.target.value)} disabled={report.isLoading} aria-describedby="report-category-note"><option value="">Todas as categorias</option>{categoryId && !data?.categories?.some(category => category.id === categoryId) && <option value={categoryId}>Categoria selecionada</option>}{data?.categories?.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label><label><span>Data inicial</span><input type="date" value={draft.from} max={draft.to} onChange={event => setDraft({ ...draft, from: event.target.value })}/></label><label><span>Data final</span><input type="date" value={draft.to} min={draft.from} onChange={event => setDraft({ ...draft, to: event.target.value })}/></label><button className="report-apply" onClick={() => setPeriod(draft)} disabled={!draft.from || !draft.to || draft.from > draft.to}><RefreshCw size={16} className={report.isFetching ? 'spin' : ''}/> Aplicar</button></section>
    <p id="report-category-note" className="report-category-note">O filtro considera vendas e pedidos que contêm produtos da categoria, com seus valores totais. Diferenças de caixa consideram toda a unidade.</p>
    {report.isError && <div className="notice error-notice"><div><strong>Não foi possível gerar o relatório</strong><span>{report.error instanceof ApiError ? report.error.message : 'Tente novamente em instantes.'}</span></div><button onClick={() => void report.refetch()}>Tentar novamente</button></div>}
    {exportJob.data?.status === 'failed' && <div className="notice error-notice"><div><strong>A exportação falhou</strong><span>{exportJob.data.error ?? 'Solicite o arquivo novamente.'}</span></div><button onClick={() => setJobId('')}>Fechar</button></div>}
    <Outlet context={{ data, loading: report.isLoading, failed: report.isError, filterKey: `${establishmentId}-${period.from}-${period.to}-${categoryId}` } satisfies ReportContext}/>
  </div>
}

const differenceInDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / 86_400_000) + 1
