import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { AppLanguage } from '../i18n/LanguageContext'

type TrendPoint = { label: string; sales: number; invoices: number }
type StatusPoint = { status: string; label: string; count: number }

type DashboardChartsProps = {
  loading: boolean
  trend: TrendPoint[]
  statusMix: StatusPoint[]
  periodInvoices: number
  periodSales: number
  language: AppLanguage
  t: (key: string) => string
  currency: (value: number) => string
}

const statusColors: Record<string, string> = {
  paid: '#3e8b5b',
  pending: '#e1a34b',
  partially_refunded: '#6e9cc4',
  refunded: '#8a73b5',
  void: '#a4aaa4',
}

export default function DashboardCharts({
  loading, trend, statusMix, periodInvoices, periodSales, language, t, currency,
}: DashboardChartsProps) {
  const chartTooltipStyle = {
    border: '1px solid #e8eee8',
    borderRadius: 10,
    boxShadow: '0 8px 24px #263b2b14',
    fontSize: 11,
  }
  const emptyState = (message: string) => <div className="dashboard-chart-empty">{message}</div>

  return (
    <section className="dashboard-chart-grid" aria-label={t('Business analytics')}>
      <article className="dashboard-chart-card dashboard-sales-chart">
        <header><div><h2>{t('Sales trend')}</h2><p>{t('Paid sales across the selected period')}</p></div><strong>{loading ? '—' : currency(periodSales)}</strong></header>
        <div className="dashboard-chart">
          {loading ? emptyState(t('Loading reports…')) : periodInvoices === 0 ? emptyState(t('No sales in this period yet.')) : <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs><linearGradient id="dashboardSalesGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3e8b5b" stopOpacity={0.24} /><stop offset="95%" stopColor="#3e8b5b" stopOpacity={0.01} /></linearGradient></defs>
              <CartesianGrid stroke="#edf1ed" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#929a93', fontSize: 10 }} minTickGap={8} />
              <YAxis axisLine={false} tickLine={false} width={48} tick={{ fill: '#929a93', fontSize: 9 }} tickFormatter={(value) => new Intl.NumberFormat(language === 'ta' ? 'ta-IN' : language === 'hi' ? 'hi-IN' : 'en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value))} />
              <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => currency(Number(value ?? 0))} />
              <Area type="monotone" dataKey="sales" name={t('Sales')} stroke="#3e8b5b" strokeWidth={2.5} fill="url(#dashboardSalesGradient)" activeDot={{ r: 5, strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>}
        </div>
      </article>
      <article className="dashboard-chart-card">
        <header><div><h2>{t('Invoice activity')}</h2><p>{t('Invoices created across the selected period')}</p></div></header>
        <div className="dashboard-chart">
          {loading ? emptyState(t('Loading reports…')) : periodInvoices === 0 ? emptyState(t('No invoices in this period yet.')) : <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#edf1ed" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#929a93', fontSize: 10 }} minTickGap={8} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#929a93', fontSize: 9 }} />
              <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [Number(value ?? 0), t('Invoices')]} />
              <Bar dataKey="invoices" name={t('Invoices')} fill="#80ae88" radius={[5, 5, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>}
        </div>
      </article>
      <article className="dashboard-chart-card">
        <header><div><h2>{t('Invoice status')}</h2><p>{t('Payment and invoice status breakdown')}</p></div></header>
        <div className="dashboard-status-chart">
          {loading ? emptyState(t('Loading reports…')) : statusMix.length === 0 ? emptyState(t('No invoices in this period yet.')) : <>
            <ResponsiveContainer width="52%" height={190}>
              <PieChart><Pie data={statusMix} dataKey="count" nameKey="label" innerRadius={48} outerRadius={72} paddingAngle={3} stroke="none">{statusMix.map((entry) => <Cell key={entry.status} fill={statusColors[entry.status] ?? '#9aa59b'} />)}</Pie><Tooltip contentStyle={chartTooltipStyle} formatter={(value, name) => [Number(value ?? 0), name]} /></PieChart>
            </ResponsiveContainer>
            <div className="dashboard-status-legend">{statusMix.map((entry) => <div key={entry.status}><span style={{ backgroundColor: statusColors[entry.status] ?? '#9aa59b' }} /><span>{entry.label}</span><strong>{entry.count}</strong></div>)}</div>
          </>}
        </div>
      </article>
    </section>
  )
}
