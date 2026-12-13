import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight, BarChart3, Boxes, Check, Download, Edit3, Filter,
  Plus, Printer, Search, ShoppingBag, Tag, Trash2, Users,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { downloadInvoicePdf, type InvoiceLine } from '../lib/invoicePdf'

export type ModuleProps = { businessId: string; businessName: string }

const money = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(value)

export function ProductsPage({ businessId }: ModuleProps) {
  type Product = {
    id: string; name: string; sku: string | null; selling_price: number;
    purchase_price: number | null; unit: string; tax_rate: number;
    is_active: boolean; track_inventory: boolean; category_id: string | null;
  }
  type Category = { id: string; name: string; is_active: boolean }
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [categoryManager, setCategoryManager] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [categoryBusy, setCategoryBusy] = useState(false)
  const [categoryError, setCategoryError] = useState('')

  async function load() {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [productResult, categoryResult] = await Promise.all([
      supabase.from('products').select('id,name,sku,selling_price,purchase_price,unit,tax_rate,is_active,track_inventory,category_id').eq('business_id', businessId).order('name'),
      supabase.from('categories').select('id,name,is_active').eq('business_id', businessId).order('sort_order'),
    ])
    if (productResult.error) setError(productResult.error.message)
    else setProducts((productResult.data ?? []) as Product[])
    if (categoryResult.error) setError(categoryResult.error.message)
    else setCategories((categoryResult.data ?? []) as Category[])
    setLoading(false)
  }

  useEffect(() => { void load() }, [businessId])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const form = new FormData(event.currentTarget)
    const payload = {
      business_id: businessId,
      name: String(form.get('name')).trim(),
      sku: String(form.get('sku')).trim() || null,
      category_id: selectedCategoryId || null,
      selling_price: Number(form.get('selling_price')),
      purchase_price: form.get('purchase_price') === '' ? null : Number(form.get('purchase_price')),
      unit: String(form.get('unit')),
      tax_rate: Number(form.get('tax_rate')),
      track_inventory: form.get('track_inventory') === 'on',
      is_active: true,
    }
    const result = editing
      ? await supabase.from('products').update(payload).eq('id', editing.id).eq('business_id', businessId)
      : await supabase.from('products').insert(payload).select('id').single()
    if (result.error) setError(result.error.message)
    else {
      const productId = editing?.id ?? ('data' in result ? (result.data as { id: string } | null)?.id : undefined)
      if (productId) {
        const existingVariant = await supabase.from('product_variants').select('id').eq('business_id', businessId).eq('product_id', productId).limit(1).maybeSingle()
        const variantPayload = {
          business_id: businessId,
          product_id: productId,
          name: payload.unit,
          unit: payload.unit,
          sku: payload.sku,
          selling_price: payload.selling_price,
          purchase_price: payload.purchase_price,
          is_active: true,
        }
        if (existingVariant.data) {
          const variantResult = await supabase.from('product_variants').update(variantPayload).eq('id', existingVariant.data.id).eq('business_id', businessId)
          if (variantResult.error) setError(variantResult.error.message)
        } else {
          const variantResult = await supabase.from('product_variants').insert(variantPayload).select('id').single()
          if (variantResult.error) setError(variantResult.error.message)
          else if (variantResult.data) {
            await supabase.from('inventory').insert({
              business_id: businessId,
              variant_id: variantResult.data.id,
              quantity: 0,
              low_stock_threshold: 5,
            })
          }
        }
      }
      setEditor(false)
      setEditing(null)
      await load()
    }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const name = categoryName.trim()
    if (!name) {
      setCategoryError('Enter a category name.')
      return
    }
    setCategoryBusy(true)
    setCategoryError('')
    const result = editingCategory
      ? await supabase.from('categories').update({ name }).eq('id', editingCategory.id).eq('business_id', businessId).select('id,name,is_active').single()
      : await supabase.from('categories').insert({ business_id: businessId, name }).select('id,name,is_active').single()
    setCategoryBusy(false)
    if (result.error) {
      setCategoryError(result.error.message)
      return
    }
    const saved = result.data as Category
    if (saved.is_active) setSelectedCategoryId(saved.id)
    setCategoryName('')
    setEditingCategory(null)
    await load()
  }

  async function toggleCategory(category: Category) {
    if (!supabase) return
    setCategoryError('')
    const { error } = await supabase.from('categories')
      .update({ is_active: !category.is_active })
      .eq('id', category.id)
      .eq('business_id', businessId)
    if (error) {
      setCategoryError(error.message)
      return
    }
    if (!category.is_active) setSelectedCategoryId(category.id)
    else if (selectedCategoryId === category.id) setSelectedCategoryId('')
    await load()
  }

  async function remove(product: Product) {
    if (!supabase || !window.confirm(`Delete ${product.name}? Completed invoices keep their item snapshots.`)) return
    const result = await supabase.from('products').update({ is_active: false }).eq('id', product.id).eq('business_id', businessId)
    if (result.error) setError(result.error.message)
    else await load()
  }

  const visible = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase()) ||
    product.sku?.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="module-page">
      <div className="module-header"><div><p className="eyebrow muted">CATALOG</p><h1>Products</h1><p>Manage what your team can sell.</p></div><div className="module-header-actions"><button className="button button-secondary" onClick={() => { setCategoryError(''); setCategoryManager(true) }}><Tag size={15} /> Categories</button><button className="button button-primary" onClick={() => { setEditing(null); setSelectedCategoryId(''); setEditor(true) }}><Plus size={16} /> Add product</button></div></div>
      <div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products or SKU" /></div><button className="module-filter"><Filter size={14} /> All products</button></div>
      {error && <div className="form-message form-error">{error}</div>}
      <div className="data-card"><table><thead><tr><th>Product</th><th>SKU / barcode</th><th>Unit</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead><tbody>
        {loading ? <tr><td colSpan={7}><div className="table-loading">Loading catalog…</div></td></tr> :
          visible.length === 0 ? <tr><td colSpan={7}><div className="table-empty"><Boxes size={24} /><strong>No products yet</strong><span>Add your first product to build this catalog.</span></div></td></tr> :
            visible.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.sku ?? '—'}</td><td>{product.unit}</td><td>{money(product.selling_price)}</td><td>{product.track_inventory ? 'Tracked' : 'Not tracked'}</td><td><span className={product.is_active ? 'status-pill paid' : 'status-pill void'}>{product.is_active ? 'Active' : 'Inactive'}</span></td><td><div className="row-actions"><button onClick={() => { setEditing(product); setSelectedCategoryId(product.category_id ?? ''); setEditor(true) }} aria-label={`Edit ${product.name}`}><Edit3 size={14} /></button><button onClick={() => void remove(product)} aria-label={`Delete ${product.name}`}><Trash2 size={14} /></button></div></td></tr>)}
      </tbody></table></div>
      {editor && <div className="modal-layer"><button className="modal-backdrop" onClick={() => setEditor(false)} /><form className="editor-modal" onSubmit={save}><header><div><p className="eyebrow muted">PRODUCT DETAILS</p><h2>{editing ? 'Edit product' : 'Add product'}</h2></div><button type="button" className="icon-button" onClick={() => setEditor(false)}>×</button></header><div className="editor-grid"><label>Product name<input name="name" defaultValue={editing?.name} required /></label><label><span>SKU / barcode <em className="optional-label">Optional</em></span><input name="sku" defaultValue={editing?.sku ?? ''} placeholder="Enter only if you use one" /></label><label>Category<div className="category-select-row"><select name="category" value={selectedCategoryId} onChange={(event) => setSelectedCategoryId(event.target.value)}><option value="">Uncategorized</option>{categories.map((category) => <option value={category.id} key={category.id} disabled={!category.is_active}>{category.name}{category.is_active ? '' : ' (archived)'}</option>)}</select><button type="button" className="inline-add-category" onClick={() => { setCategoryError(''); setCategoryManager(true) }} title="Add a category"><Plus size={15} /></button></div></label><label>Unit<select name="unit" defaultValue={editing?.unit ?? 'piece'}>{['piece','kg','gram','litre','ml','packet','box','dozen','metre','custom'].map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label><label>Selling price<input name="selling_price" type="number" min="0" step="0.01" defaultValue={editing?.selling_price ?? ''} required /></label><label>Purchase price<input name="purchase_price" type="number" min="0" step="0.01" defaultValue={editing?.purchase_price ?? ''} /></label><label>GST / tax %<input name="tax_rate" type="number" min="0" max="100" step="0.01" defaultValue={editing?.tax_rate ?? 0} /></label><label className="check-label"><input type="checkbox" name="track_inventory" defaultChecked={editing?.track_inventory ?? true} /> Track inventory</label></div><footer><button type="button" className="button button-secondary" onClick={() => setEditor(false)}>Cancel</button><button className="button button-primary" type="submit">{editing ? 'Save changes' : 'Add product'} <ArrowRight size={15} /></button></footer></form></div>}
      {categoryManager && <div className="modal-layer category-modal-layer"><button className="modal-backdrop" onClick={() => { setCategoryManager(false); setEditingCategory(null); setCategoryName('') }} /><section className="editor-modal category-modal"><header><div><p className="eyebrow muted">PRODUCT ORGANIZATION</p><h2>Manage categories</h2></div><button type="button" className="icon-button" onClick={() => { setCategoryManager(false); setEditingCategory(null); setCategoryName('') }}>×</button></header><form className="category-create-form" onSubmit={saveCategory}><label>{editingCategory ? 'Edit category name' : 'New category'}<div><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="e.g. Fresh produce" maxLength={100} required /><button className="button button-primary" disabled={categoryBusy}>{editingCategory ? 'Save' : 'Add'} <Plus size={14} /></button></div></label>{categoryError && <div className="form-message form-error">{categoryError}</div>}{editingCategory && <button type="button" className="text-button" onClick={() => { setEditingCategory(null); setCategoryName(''); setCategoryError('') }}>Cancel edit</button>}</form><div className="category-list">{categories.length === 0 ? <div className="category-list-empty">No categories yet. Add one above.</div> : categories.map((category) => <div className="category-row" key={category.id}><span className="category-row-icon"><Tag size={15} /></span><strong>{category.name}</strong><span className={category.is_active ? 'status-pill paid' : 'status-pill void'}>{category.is_active ? 'Active' : 'Archived'}</span><button type="button" className="icon-button" onClick={() => { setEditingCategory(category); setCategoryName(category.name); setCategoryError('') }} aria-label={`Edit ${category.name}`}><Edit3 size={14} /></button><button type="button" className="category-toggle" onClick={() => void toggleCategory(category)}>{category.is_active ? 'Archive' : 'Restore'}</button></div>)}</div><footer><button type="button" className="button button-secondary" onClick={() => setCategoryManager(false)}>Done</button></footer></section></div>}
    </div>
  )
}

export function CustomersPage({ businessId }: ModuleProps) {
  type Customer = { id: string; name: string | null; phone: string; email: string | null; created_at: string }
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('customers').select('id,name,phone,email,created_at').eq('business_id', businessId).order('updated_at', { ascending: false }).then(({ data, error }) => {
      if (!error) setCustomers((data ?? []) as Customer[])
      setLoading(false)
    })
  }, [businessId])
  const visible = customers.filter((customer) => `${customer.name ?? ''} ${customer.phone} ${customer.email ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">RELATIONSHIPS</p><h1>Customers</h1><p>People who make your business run.</p></div></div><div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or phone" /></div></div><div className="data-card"><table><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Added</th></tr></thead><tbody>{loading ? <tr><td colSpan={4}><div className="table-loading">Loading customers…</div></td></tr> : visible.length === 0 ? <tr><td colSpan={4}><div className="table-empty"><Users size={24} /><strong>No customers found</strong><span>Customers are added when you enter details at checkout.</span></div></td></tr> : visible.map((customer) => <tr key={customer.id}><td><strong>{customer.name || 'Walk-in customer'}</strong></td><td>{customer.phone}</td><td>{customer.email || '—'}</td><td>{new Date(customer.created_at).toLocaleDateString('en-IN')}</td></tr>)}</tbody></table></div></div>
}

export function TransactionsPage({ businessId }: ModuleProps) {
  type Invoice = {
    id: string; invoice_number: string; customer_name: string | null; customer_phone: string | null;
    grand_total: number; subtotal: number; discount_total: number; tax_total: number;
    status: string; created_at: string;
    business_snapshot: { name?: string; address?: string | null; phone?: string | null; gstin?: string | null };
    payments: { payment_method: string; status: string; amount: number }[] | null;
  }
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('invoices').select('id,invoice_number,customer_name,customer_phone,grand_total,subtotal,discount_total,tax_total,status,created_at,business_snapshot,payments(payment_method,status,amount)').eq('business_id', businessId).order('created_at', { ascending: false }).then(({ data, error }) => {
      if (!error) setInvoices((data ?? []) as unknown as Invoice[])
      setLoading(false)
    })
  }, [businessId])

  async function download(invoice: Invoice, shouldPrint = false) {
    if (!supabase) return
    const printWindow = shouldPrint ? window.open('about:blank', '_blank') : null
    if (shouldPrint && !printWindow) {
      window.alert('Allow pop-ups to print this invoice.')
      return
    }
    const { data, error } = await supabase.from('invoice_items')
      .select('product_name,variant_name,sku,quantity,unit_price,discount_amount,tax_rate,tax_amount,line_total')
      .eq('business_id', businessId)
      .eq('invoice_id', invoice.id)
    if (error) {
      printWindow?.close()
      window.alert(`Could not load invoice items: ${error.message}`)
      return
    }
    const payment = invoice.payments?.[0]
    const amountReceived = Number(payment?.amount ?? invoice.grand_total)
    downloadInvoicePdf({
      business: invoice.business_snapshot ?? { name: 'Your business' },
      invoiceNumber: invoice.invoice_number,
      date: invoice.created_at,
      customerName: invoice.customer_name,
      customerPhone: invoice.customer_phone,
      items: (data ?? []) as InvoiceLine[],
      subtotal: Number(invoice.subtotal),
      discount: Number(invoice.discount_total),
      tax: Number(invoice.tax_total),
      total: Number(invoice.grand_total),
      paymentMethod: payment?.payment_method ?? 'other',
      paymentStatus: payment?.status ?? invoice.status,
      amountReceived,
      change: payment?.payment_method === 'cash' ? Math.max(0, amountReceived - Number(invoice.grand_total)) : 0,
    }, printWindow)
  }

  const visible = invoices.filter((invoice) => `${invoice.invoice_number} ${invoice.customer_name ?? ''} ${invoice.customer_phone ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">MONEY IN</p><h1>Transactions</h1><p>Search and manage completed bills.</p></div></div><div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice or customer" /></div><button className="module-filter"><Download size={14} /> Export CSV</button></div><div className="data-card"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Payment</th><th>Total</th><th>Status</th><th /></tr></thead><tbody>{loading ? <tr><td colSpan={7}><div className="table-loading">Loading transactions…</div></td></tr> : visible.length === 0 ? <tr><td colSpan={7}><div className="table-empty"><ShoppingBag size={24} /><strong>No bills found</strong><span>Completed bills will stay here permanently.</span></div></td></tr> : visible.map((invoice) => <tr key={invoice.id}><td><strong>{invoice.invoice_number}</strong></td><td>{invoice.customer_name || 'Walk-in'}<small className="table-subtext">{invoice.customer_phone || '—'}</small></td><td>{new Date(invoice.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{invoice.payments?.[0]?.payment_method || '—'}</td><td>{money(invoice.grand_total)}</td><td><span className={`status-pill ${invoice.status}`}>{invoice.status}</span></td><td><div className="row-actions"><button onClick={() => void download(invoice)} aria-label={`Download ${invoice.invoice_number}`}><Download size={14} /></button><button aria-label={`Print ${invoice.invoice_number}`} onClick={() => void download(invoice, true)}><Printer size={14} /></button></div></td></tr>)}</tbody></table></div></div>
}

export function ReportsPage({ businessId }: ModuleProps) {
  type Invoice = { grand_total: number; subtotal: number; tax_total: number; discount_total: number; created_at: string }
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('invoices').select('grand_total,subtotal,tax_total,discount_total,created_at').eq('business_id', businessId).order('created_at', { ascending: true }).then(({ data, error }) => {
      if (!error) setInvoices((data ?? []) as Invoice[])
      setLoading(false)
    })
  }, [businessId])
  const gross = invoices.reduce((sum, invoice) => sum + Number(invoice.subtotal), 0)
  const discounts = invoices.reduce((sum, invoice) => sum + Number(invoice.discount_total), 0)
  const taxes = invoices.reduce((sum, invoice) => sum + Number(invoice.tax_total), 0)
  const net = invoices.reduce((sum, invoice) => sum + Number(invoice.grand_total), 0)
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">INSIGHTS</p><h1>Reports</h1><p>Understand sales, tax, discounts and revenue.</p></div><button className="button button-secondary" onClick={() => {
    const csv = ['metric,amount',`gross_sales,${gross}`,`discounts,${discounts}`,`tax,${taxes}`,`net_revenue,${net}`].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'ledgerly-report.csv'
    link.click()
  }}><Download size={15} /> Export CSV</button></div>{loading ? <div className="table-loading">Loading reports…</div> : <><div className="report-grid"><article><span>Gross sales</span><strong>{money(gross)}</strong></article><article><span>Discounts</span><strong>{money(discounts)}</strong></article><article><span>Tax collected</span><strong>{money(taxes)}</strong></article><article><span>Net revenue</span><strong>{money(net)}</strong></article></div><div className="report-chart-card"><header><div><h2>Sales by invoice</h2><p>Recorded transaction values</p></div><BarChart3 size={18} /></header><div className="simple-bars">{invoices.slice(-12).map((invoice, index) => <div key={index}><span style={{ height: `${Math.max(8, Number(invoice.grand_total) / Math.max(...invoices.map((entry) => Number(entry.grand_total)), 1) * 100)}%` }} /><small>{new Date(invoice.created_at).getDate()}</small></div>)}</div></div></>}</div>
}

export function SettingsPage({ businessId, businessName }: ModuleProps) {
  const [name, setName] = useState(businessName)
  const [address, setAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [gstin, setGstin] = useState('')
  const [upiId, setUpiId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!supabase) return
    void supabase.from('businesses').select('name,address,phone,gstin').eq('id', businessId).maybeSingle().then(({ data }) => {
      if (data) {
        setName(data.name)
        setAddress(data.address ?? '')
        setPhone(data.phone ?? '')
        setGstin(data.gstin ?? '')
      }
    })
  }, [businessId])
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMessage('')
    const { error } = await supabase.from('businesses').update({ name, address, phone, gstin }).eq('id', businessId)
    if (error) {
      setMessage(error.message)
      setBusy(false)
      return
    }

    const { error: paymentError } = await supabase.from('payment_methods').upsert({
        business_id: businessId, method: 'upi', label: 'UPI', is_enabled: Boolean(upiId),
        configuration: { upi_id: upiId },
      }, { onConflict: 'business_id,method' })
    setMessage(paymentError?.message ?? 'Business settings saved.')
    setBusy(false)
  }
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">BUSINESS</p><h1>Settings</h1><p>Keep your shop and invoice details accurate.</p></div></div><form className="settings-card" onSubmit={save}><section><h2>Business profile</h2><div className="settings-grid"><label>Business name<input value={name} onChange={(event) => setName(event.target.value)} required /></label><label>Phone number<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label className="full-field">Address<textarea value={address} onChange={(event) => setAddress(event.target.value)} /></label><label>GSTIN<input value={gstin} onChange={(event) => setGstin(event.target.value)} /></label></div></section><section><h2>Payment methods</h2><div className="settings-grid"><label>UPI ID<input value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="shop@bank" /><small>Used to form a customer payment QR. Display alone does not confirm payment.</small></label></div></section>{message && <div className={message.includes('saved') ? 'form-message form-success' : 'form-message form-error'}>{message}</div>}<footer><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'} <Check size={15} /></button></footer></form></div>
}
