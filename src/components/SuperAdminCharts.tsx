import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'

type Shop = {
  business_id: string
  shop_name: string
  district: string | null
  product_count: number | string
  invoice_count: number | string
  order_count: number | string
}

const colors = ['#287c54', '#75a87d', '#e3a34b', '#6296b3', '#967bb3', '#d47b62', '#a8b86b']
const tooltipStyle = { border: '1px solid #e8eee8', borderRadius: 10, boxShadow: '0 8px 24px #263b2b14', fontSize: 11 }

export default function SuperAdminCharts({ shops, onDistrictSelect }: { shops: Shop[]; onDistrictSelect: (district: string) => void }) {
  const districtTotals = Array.from(shops.reduce((totals, shop) => {
    const district = shop.district || 'Not specified'
    totals.set(district, (totals.get(district) ?? 0) + 1)
    return totals
  }, new Map<string, number>()), ([district, count]) => ({ district, count }))
    .sort((a, b) => b.count - a.count)

  const activeShops = [...shops]
    .sort((a, b) => Number(b.order_count) + Number(b.invoice_count) - Number(a.order_count) - Number(a.invoice_count))
    .slice(0, 8)
    .map((shop) => ({
      name: shop.shop_name.length > 16 ? `${shop.shop_name.slice(0, 15)}…` : shop.shop_name,
      fullName: shop.shop_name,
      Products: Number(shop.product_count),
      Invoices: Number(shop.invoice_count),
      Orders: Number(shop.order_count),
    }))

  return (
    <section className="platform-insights" aria-label="Platform insights">
      <article className="platform-insight-card">
        <header><div><h2>Shops by district / state</h2><p>Select a location to filter the shop list.</p></div></header>
        {districtTotals.length === 0 ? <div className="platform-insight-empty">District insights will appear when shops are registered.</div> : <div className="platform-district-chart">
          <ResponsiveContainer width="48%" height={220}>
            <PieChart>
              <Pie data={districtTotals} dataKey="count" nameKey="district" innerRadius={48} outerRadius={78} paddingAngle={3} stroke="none" onClick={(entry) => onDistrictSelect(entry.name === 'Not specified' ? '' : String(entry.name ?? ''))}>
                {districtTotals.map((entry, index) => <Cell key={entry.district} fill={colors[index % colors.length]} style={{ cursor: 'pointer' }} />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [Number(value ?? 0), name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="platform-district-legend">
            {districtTotals.slice(0, 8).map((entry, index) => <button key={entry.district} type="button" onClick={() => onDistrictSelect(entry.district === 'Not specified' ? '' : entry.district)}><i style={{ background: colors[index % colors.length] }} /><span>{entry.district}</span><strong>{entry.count}</strong></button>)}
            {districtTotals.length > 8 && <small>+{districtTotals.length - 8} more districts</small>}
          </div>
        </div>}
      </article>
      <article className="platform-insight-card platform-activity-card">
        <header><div><h2>Shop activity</h2><p>Products, invoices, and customer orders by shop.</p></div></header>
        {activeShops.length === 0 ? <div className="platform-insight-empty">Activity insights will appear when shops are registered.</div> : <div className="platform-activity-chart">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={activeShops} margin={{ top: 8, right: 8, left: -18, bottom: 4 }}>
              <CartesianGrid stroke="#edf1ed" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#7c887e', fontSize: 9 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#929a93', fontSize: 9 }} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''} />
              <Bar dataKey="Products" fill="#75a87d" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Invoices" fill="#287c54" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Orders" fill="#e3a34b" radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
          <div className="platform-chart-legend"><span><i className="products" /> Products</span><span><i className="invoices" /> Invoices</span><span><i className="orders" /> Orders</span></div>
        </div>}
      </article>
    </section>
  )
}
