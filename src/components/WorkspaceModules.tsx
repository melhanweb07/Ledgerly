import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import {
  ArrowRight, BarChart3, Boxes, Check, Download, Edit3, Eye, EyeOff, Filter,
  MessageCircle, Plus, Printer, Search, ShoppingBag, Tag, Trash2, Users, Clock3,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { createInvoicePdfBlob, downloadInvoicePdf, type InvoiceLine, type InvoicePdfData } from '../lib/invoicePdf'
import { DEFAULT_INVOICE_DESIGN, parseInvoiceDesign, type InvoiceDesign } from '../lib/invoiceDesign'
import { localeForLanguage, useLanguage } from '../i18n/LanguageContext'
import { getProductImageCatalogForBusinessType } from '../data/productImageCatalog'
import { isTamilNaduState, tamilNaduDistricts } from '../data/tamilNaduDistricts'
import ProductImageAttribution from './ProductImageAttribution'

export type ModuleProps = { businessId: string; businessName: string; businessType?: string }

type VariantDraft = {
  id: string | null
  name: string
  sku: string
  sellingPrice: string
  purchasePrice: string
}

const createVariantDraft = (): VariantDraft => ({
  id: null,
  name: '',
  sku: '',
  sellingPrice: '',
  purchasePrice: '',
})

const maxProductImageBytes = 1_000_000

const money = (value: number, language: 'en' | 'hi' | 'ta' = 'en') => new Intl.NumberFormat(language === 'ta' ? 'ta-IN' : language === 'hi' ? 'hi-IN' : 'en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(value)

export function ProductsPage({ businessId, businessType = 'retail' }: ModuleProps) {
  const { language, t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  type Product = {
    id: string; name: string; sku: string | null; selling_price: number;
    purchase_price: number | null; unit: string; tax_rate: number;
    is_active: boolean; category_id: string | null; image_url: string | null;
  }
  type Category = { id: string; name: string; is_active: boolean }
  const [products, setProducts] = useState<Product[]>([])
  const [subscriptionProductLimit, setSubscriptionProductLimit] = useState<50 | 70 | 130>(50)
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<string | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [selectedImageUrl, setSelectedImageUrl] = useState('')
  const [productImageFile, setProductImageFile] = useState<File | null>(null)
  const [productImagePreview, setProductImagePreview] = useState('')
  const [productImageError, setProductImageError] = useState('')
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([createVariantDraft()])
  const [originalVariantIds, setOriginalVariantIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [busyProductId, setBusyProductId] = useState<string | null>(null)
  const [categoryManager, setCategoryManager] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [categoryBusy, setCategoryBusy] = useState(false)
  const [categoryError, setCategoryError] = useState('')
  const [showProductUpgrade, setShowProductUpgrade] = useState(false)
  const [productUpgradeLimit, setProductUpgradeLimit] = useState<70 | 130>(70)
  const [openedRequestedProductEditor, setOpenedRequestedProductEditor] = useState(false)
  const [resolvedBusinessType, setResolvedBusinessType] = useState(businessType)
  const imageCatalog = getProductImageCatalogForBusinessType(resolvedBusinessType)
  const imageCategories = [...new Set(imageCatalog.map((image) => image.category))]

  useEffect(() => {
    if (!productImageFile) {
      setProductImagePreview('')
      return
    }
    const previewUrl = URL.createObjectURL(productImageFile)
    setProductImagePreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [productImageFile])

  async function load() {
    if (!supabase) return
    setLoading(true)
    setError('')
    const [productResult, categoryResult, businessResult] = await Promise.all([
      supabase.from('products').select('id,name,sku,selling_price,purchase_price,unit,tax_rate,is_active,category_id,image_url').eq('business_id', businessId).order('name'),
      supabase.from('categories').select('id,name,is_active').eq('business_id', businessId).order('sort_order'),
      supabase.from('businesses').select('subscription_product_limit,subscription_expires_at').eq('id', businessId).maybeSingle(),
    ])
    if (productResult.error) setError(productResult.error.message)
    else setProducts((productResult.data ?? []) as Product[])
    if (categoryResult.error) setError(categoryResult.error.message)
    else setCategories((categoryResult.data ?? []) as Category[])
    if (businessResult.error) setError(businessResult.error.message)
    else {
      const savedLimit = businessResult.data?.subscription_product_limit
      setSubscriptionProductLimit(savedLimit === 130 ? 130 : savedLimit === 70 ? 70 : 50)
      setSubscriptionExpiresAt(businessResult.data?.subscription_expires_at ?? null)
    }
    setLoading(false)
  }

  useEffect(() => { void load() }, [businessId])
  useEffect(() => {
    if (location.search.includes('addProduct=1') && !openedRequestedProductEditor && !loading) {
      setOpenedRequestedProductEditor(true)
      navigate('/app/products', { replace: true })
      void openEditor()
    }
  }, [location.search, loading, openedRequestedProductEditor])
  useEffect(() => {
    if (!supabase) return
    void supabase.from('businesses').select('business_type').eq('id', businessId).maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setError(error.message)
          return
        }
        setResolvedBusinessType(data?.business_type ?? businessType)
      })
  }, [businessId, businessType])

  async function openEditor(product?: Product) {
    setError('')
    if (!product) {
      const hasActiveSubscription = subscriptionExpiresAt !== null && new Date(subscriptionExpiresAt).getTime() > Date.now()
      const productLimit = hasActiveSubscription ? subscriptionProductLimit : 50
      if (products.length >= 130) {
        setError(t('You have reached the 130-product maximum.'))
        return
      }
      if (products.length >= productLimit) {
        setProductUpgradeLimit(products.length >= 70 ? 130 : 70)
        setShowProductUpgrade(true)
        return
      }
    }
    setEditing(product ?? null)
    setSelectedImageUrl(product?.image_url ?? '')
    setProductImageFile(null)
    setProductImageError('')
    setSelectedCategoryId(product?.category_id ?? '')
    if (!product) {
      setOriginalVariantIds([])
      setVariantDrafts([createVariantDraft()])
      setEditor(true)
      return
    }

    if (!supabase) return
    const { data, error: variantError } = await supabase
      .from('product_variants')
      .select('id,name,sku,selling_price,purchase_price,is_active')
      .eq('business_id', businessId)
      .eq('product_id', product.id)
      .eq('is_active', true)
      .order('created_at')
    if (variantError) {
      setError(variantError.message)
      return
    }
    const variants = (data ?? []) as Array<{
      id: string
      name: string
      sku: string | null
      selling_price: number
      purchase_price: number | null
    }>
    setOriginalVariantIds(variants.map((variant) => variant.id))
    setVariantDrafts(variants.length
      ? variants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          sku: variant.sku ?? '',
          sellingPrice: String(variant.selling_price),
          purchasePrice: variant.purchase_price === null ? '' : String(variant.purchase_price),
        }))
      : [{
        ...createVariantDraft(),
        name: product.unit,
        sku: product.sku ?? '',
        sellingPrice: String(product.selling_price),
        purchasePrice: product.purchase_price === null ? '' : String(product.purchase_price),
      }])
    setEditor(true)
  }

  function continueToProductUpgrade() {
    setShowProductUpgrade(false)
    navigate(`/app/subscription?limit=${productUpgradeLimit}&returnTo=products`)
  }

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setVariantDrafts((current) => current.map((variant, variantIndex) =>
      variantIndex === index ? { ...variant, ...patch } : variant))
  }

  function removeVariant(index: number) {
    setVariantDrafts((current) => current.filter((_, variantIndex) => variantIndex !== index))
  }

  function chooseProductImage(file: File | undefined) {
    setProductImageError('')
    if (!file) return
    if (file.size >= maxProductImageBytes) {
      setProductImageFile(null)
      setProductImageError('Choose an image smaller than 1 MB.')
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProductImageFile(null)
      setProductImageError('Use a JPG, PNG, or WebP image.')
      return
    }
    setSelectedImageUrl('')
    setProductImageFile(file)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const form = new FormData(event.currentTarget)
    const variants = variantDrafts.map((variant) => ({
      ...variant,
      name: variant.name.trim(),
      sku: variant.sku.trim(),
      sellingPrice: Number(variant.sellingPrice),
      purchasePrice: variant.purchasePrice.trim() === '' ? null : Number(variant.purchasePrice),
    }))
    if (variants.length === 0 || variants.some((variant) =>
      !variant.name || !Number.isFinite(variant.sellingPrice) || variant.sellingPrice < 0 ||
      (variant.purchasePrice !== null && (!Number.isFinite(variant.purchasePrice) || variant.purchasePrice < 0)))) {
      setError('Add at least one variant with a name and valid price.')
      return
    }
    setSaving(true)
    setError('')
    let imageUrl = selectedImageUrl || null
    let uploadedImagePath: string | null = null
    if (productImageFile) {
      const extensionByType: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      }
      uploadedImagePath = `${businessId}/products/${crypto.randomUUID()}.${extensionByType[productImageFile.type]}`
      const { error: uploadError } = await supabase.storage.from('product-images').upload(uploadedImagePath, productImageFile, {
        cacheControl: '31536000',
        contentType: productImageFile.type,
        upsert: false,
      })
      if (uploadError) {
        setSaving(false)
        setError(`Product image upload failed: ${uploadError.message}`)
        return
      }
      imageUrl = supabase.storage.from('product-images').getPublicUrl(uploadedImagePath).data.publicUrl
    }
    const payload = {
      business_id: businessId,
      name: String(form.get('name')).trim(),
      sku: variants[0].sku || null,
      category_id: selectedCategoryId || null,
      image_url: imageUrl,
      selling_price: variants[0].sellingPrice,
      purchase_price: variants[0].purchasePrice,
      unit: variants[0].name,
      tax_rate: Number(form.get('tax_rate')),
      track_inventory: false,
      is_active: editing?.is_active ?? true,
    }
    const result = editing
      ? await supabase.from('products').update(payload).eq('id', editing.id).eq('business_id', businessId).select('id').single()
      : await supabase.from('products').insert(payload).select('id').single()
    if (result.error) {
      if (uploadedImagePath) {
        const { error: cleanupError } = await supabase.storage.from('product-images').remove([uploadedImagePath])
        if (cleanupError) {
          setError(`Could not save product: ${result.error.message}. Uploaded image cleanup failed: ${cleanupError.message}`)
          setSaving(false)
          return
        }
      }
      setSaving(false)
      if (result.error.message.includes('50-product plan limit is reached')
        || result.error.message.includes('70-product plan limit is reached')) {
        setShowProductUpgrade(true)
        setProductUpgradeLimit(result.error.message.includes('70-product plan limit is reached') ? 130 : 70)
      } else if (result.error.message.includes('130-product maximum is reached')) {
        setError(t('You have reached the 130-product maximum.'))
      } else {
        setError(result.error.message)
      }
      return
    }
    const productId = result.data.id as string
    let saveError = ''
    for (const variant of variants) {
      const variantPayload = {
        business_id: businessId,
        product_id: productId,
        name: variant.name,
        unit: variant.name,
        sku: variant.sku || null,
        selling_price: variant.sellingPrice,
        purchase_price: variant.purchasePrice,
        is_active: true,
      }
      const variantResult = variant.id
        ? await supabase.from('product_variants').update(variantPayload).eq('id', variant.id).eq('business_id', businessId).select('id').single()
        : await supabase.from('product_variants').insert(variantPayload).select('id').single()
      if (variantResult.error) {
        saveError = variantResult.error.message
        break
      }
    }
    if (!saveError) {
      const savedVariantIds = variants.map((variant) => variant.id).filter((id): id is string => id !== null)
      const removedVariantIds = originalVariantIds.filter((id) => !savedVariantIds.includes(id))
      if (removedVariantIds.length > 0) {
        const { error: archiveError } = await supabase.from('product_variants')
          .update({ is_active: false, sku: null, barcode: null })
          .eq('business_id', businessId)
          .in('id', removedVariantIds)
        if (archiveError) saveError = archiveError.message
      }
    }
    setSaving(false)
    if (saveError) setError(`Product saved, but variant updates were incomplete: ${saveError}`)
    setEditor(false)
    setEditing(null)
    await load()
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

  async function toggleProduct(product: Product) {
    if (!supabase || busyProductId) return
    setBusyProductId(product.id)
    setError('')
    const result = await supabase.from('products')
      .update({ is_active: !product.is_active })
      .eq('id', product.id)
      .eq('business_id', businessId)
    if (result.error) setError(result.error.message)
    else await load()
    setBusyProductId(null)
  }

  const visible = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase()) ||
    product.name.toLowerCase().includes(search.toLowerCase()) ||
    product.sku?.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="module-page">
      <div className="module-header"><div><p className="eyebrow muted">{t('CATALOG')}</p><h1>{t('Products')}</h1><p>{t('Manage what your team can sell.')}</p></div><div className="module-header-actions"><button className="button button-secondary" onClick={() => { setCategoryError(''); setCategoryManager(true) }}><Tag size={15} /> {t('Categories')}</button><button className="button button-primary" onClick={() => void openEditor()}><Plus size={16} /> {t('Add product')}</button></div></div>
      <div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search products or SKU')} /></div><button className="module-filter"><Filter size={14} /> {t('All products')}</button></div>
      {error && <div className="form-message form-error">{error}</div>}
      {showProductUpgrade && <div className="modal-layer"><button className="modal-backdrop" onClick={() => setShowProductUpgrade(false)} aria-label={t('Cancel')} /><section className="editor-modal product-limit-modal"><header><div><p className="eyebrow muted">{t('PRODUCT PLAN LIMIT')}</p><h2>{t('Choose a plan for your catalog')}</h2></div><button type="button" className="icon-button" onClick={() => setShowProductUpgrade(false)} aria-label={t('Cancel')}>×</button></header><p>{productUpgradeLimit === 70 ? t('The ₹370 plan supports up to 70 products. For larger catalogs, the ₹530 plan supports up to 130. Continue to subscription to choose a plan. Limits update after payment is verified.') : t('The ₹530 enterprise plan supports up to 130 products. Continue to subscription to upgrade. Your limit updates after payment is verified.')}</p><footer><button type="button" className="button button-secondary" onClick={() => setShowProductUpgrade(false)}>{t('Cancel')}</button><button type="button" className="button button-primary" onClick={continueToProductUpgrade}>{t('View product plans')} <ArrowRight size={15} /></button></footer></section></div>}
      <div className="data-card"><table><thead><tr><th>Product</th><th>SKU / barcode</th><th>Unit</th><th>Price</th><th>Status</th><th /></tr></thead><tbody>
        {loading ? <tr><td colSpan={6}><div className="table-loading">{t('Loading catalog…')}</div></td></tr> :
          visible.length === 0 ? <tr><td colSpan={6}><div className="table-empty"><Boxes size={24} /><strong>{t('No products yet')}</strong><span>{t('Add your first product to build this catalog.')}</span></div></td></tr> :
            visible.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.sku ?? '—'}</td><td>{product.unit}</td><td>{money(product.selling_price, language)}</td><td><span className={product.is_active ? 'status-pill paid' : 'status-pill void'}>{product.is_active ? t('Active') : t('Inactive')}</span></td><td><div className="row-actions"><button onClick={() => void toggleProduct(product)} disabled={busyProductId !== null} aria-label={`${product.is_active ? t('Disable') : t('Enable')} ${product.name}`} title={product.is_active ? t('Hide from customers') : t('Show to customers')}>{product.is_active ? <EyeOff size={14} /> : <Eye size={14} />}</button><button onClick={() => void openEditor(product)} aria-label={`${t('Edit')} ${product.name}`}><Edit3 size={14} /></button><button onClick={() => void remove(product)} aria-label={`${t('Delete')} ${product.name}`}><Trash2 size={14} /></button></div></td></tr>)}
      </tbody></table></div>
      {editor && <div className="modal-layer"><button className="modal-backdrop" onClick={() => setEditor(false)} /><form className="editor-modal product-editor-modal" onSubmit={save}>
        <header><div><p className="eyebrow muted">{t('PRODUCT DETAILS')}</p><h2>{editing ? t('Edit product') : t('Add product')}</h2></div><button type="button" className="icon-button" onClick={() => setEditor(false)}>×</button></header>
        <div className="editor-grid">
          <label>{t('Product name')}<input name="name" defaultValue={editing?.name} maxLength={160} required /></label>
          <label>Category<div className="category-select-row"><select name="category" value={selectedCategoryId} onChange={(event) => setSelectedCategoryId(event.target.value)}><option value="">Uncategorized</option>{categories.map((category) => <option value={category.id} key={category.id} disabled={!category.is_active}>{category.name}{category.is_active ? '' : ' (archived)'}</option>)}</select><button type="button" className="inline-add-category" onClick={() => { setCategoryError(''); setCategoryManager(true) }} title="Add a category"><Plus size={15} /></button></div></label>
          <label>GST / tax %<input name="tax_rate" type="number" min="0" max="100" step="0.01" defaultValue={editing?.tax_rate ?? 0} /></label>
          <label className="product-image-picker">Product image<select value={selectedImageUrl} onChange={(event) => { setSelectedImageUrl(event.target.value); setProductImageFile(null); setProductImageError('') }}><option value="">No image</option>{imageCategories.map((category) => <optgroup label={category} key={category}>{imageCatalog.filter((image) => image.category === category).map((image) => <option value={image.url} key={image.name}>{image.name}{image.isReferenceImage ? ' · reference image' : ''}</option>)}</optgroup>)}</select><small>Choose a saved catalog image or leave empty for no image.</small></label>
          <label className="product-image-upload">Upload product image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseProductImage(event.target.files?.[0])} /><small>JPG, PNG, or WebP under 1 MB.</small>{productImageError && <span className="form-message form-error" role="alert">{productImageError}</span>}</label>
          {(productImagePreview || selectedImageUrl) && <div className="product-image-picker-preview"><img src={productImagePreview || selectedImageUrl} alt="Selected product" /><div><span>{productImageFile ? productImageFile.name : 'Image preview'}</span>{!productImageFile && <ProductImageAttribution imageUrl={selectedImageUrl} />}</div></div>}
          <section className="variant-editor">
            <div className="variant-editor-heading"><div><strong>Product variants</strong><span>Add each size or quantity with its own price.</span></div><button type="button" className="button button-secondary" onClick={() => setVariantDrafts((current) => [...current, createVariantDraft()])} disabled={saving}><Plus size={14} /> Add variant</button></div>
            {variantDrafts.map((variant, index) => <div className="variant-editor-row" key={variant.id ?? `new-${index}`}>
              <label>{t('Variant / unit')}<input value={variant.name} onChange={(event) => updateVariant(index, { name: event.target.value })} placeholder="e.g. 1 kg or 1/2 kg" maxLength={100} required /></label>
              <label>Selling price<input type="number" min="0" step="0.01" value={variant.sellingPrice} onChange={(event) => updateVariant(index, { sellingPrice: event.target.value })} required /></label>
              <label>Purchase price<input type="number" min="0" step="0.01" value={variant.purchasePrice} onChange={(event) => updateVariant(index, { purchasePrice: event.target.value })} /></label>
              <label>SKU / barcode <em className="optional-label">Optional</em><input value={variant.sku} onChange={(event) => updateVariant(index, { sku: event.target.value })} placeholder="Optional" /></label>
              <button type="button" className="icon-button variant-remove" onClick={() => removeVariant(index)} disabled={saving || variantDrafts.length === 1} aria-label={`Remove variant ${variant.name || index + 1}`}><Trash2 size={14} /></button>
            </div>)}
            {error && <div className="form-message form-error" role="alert">{error}</div>}
          </section>
        </div>
        <footer><button type="button" className="button button-secondary" onClick={() => setEditor(false)} disabled={saving}>{t('Cancel')}</button><button className="button button-primary" type="submit" disabled={saving}>{saving ? t('Saving…') : editing ? t('Save changes') : t('Add product')} {!saving && <ArrowRight size={15} />}</button></footer>
      </form></div>}
      {categoryManager && <div className="modal-layer category-modal-layer"><button className="modal-backdrop" onClick={() => { setCategoryManager(false); setEditingCategory(null); setCategoryName('') }} /><section className="editor-modal category-modal"><header><div><p className="eyebrow muted">PRODUCT ORGANIZATION</p><h2>Manage categories</h2></div><button type="button" className="icon-button" onClick={() => { setCategoryManager(false); setEditingCategory(null); setCategoryName('') }}>×</button></header><form className="category-create-form" onSubmit={saveCategory}><label>{editingCategory ? 'Edit category name' : 'New category'}<div><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="e.g. Fresh produce" maxLength={100} required /><button className="button button-primary" disabled={categoryBusy}>{editingCategory ? 'Save' : 'Add'} <Plus size={14} /></button></div></label>{categoryError && <div className="form-message form-error">{categoryError}</div>}{editingCategory && <button type="button" className="text-button" onClick={() => { setEditingCategory(null); setCategoryName(''); setCategoryError('') }}>Cancel edit</button>}</form><div className="category-list">{categories.length === 0 ? <div className="category-list-empty">No categories yet. Add one above.</div> : categories.map((category) => <div className="category-row" key={category.id}><span className="category-row-icon"><Tag size={15} /></span><strong>{category.name}</strong><span className={category.is_active ? 'status-pill paid' : 'status-pill void'}>{category.is_active ? 'Active' : 'Archived'}</span><button type="button" className="icon-button" onClick={() => { setEditingCategory(category); setCategoryName(category.name); setCategoryError('') }} aria-label={`Edit ${category.name}`}><Edit3 size={14} /></button><button type="button" className="category-toggle" onClick={() => void toggleCategory(category)}>{category.is_active ? 'Archive' : 'Restore'}</button></div>)}</div><footer><button type="button" className="button button-secondary" onClick={() => setCategoryManager(false)}>Done</button></footer></section></div>}
    </div>
  )
}

export function OrdersPage({ businessId, businessName }: ModuleProps) {
  const { language, t } = useLanguage()
  type OrderItem = {
    id: string; product_name: string; variant_name: string; sku: string | null;
    quantity: number; unit_price: number; tax_rate: number; tax_amount: number; line_total: number
  }
  type ShopOrder = {
    id: string; order_number: string; customer_name: string; customer_phone: string;
    status: 'pending' | 'accepted' | 'ready' | 'invoiced' | 'cancelled';
    subtotal: number; tax_total: number; grand_total: number; invoice_id: string | null;
    pickup_at: string | null; fulfillment_method: 'pickup' | 'delivery'; delivery_address: string | null;
    delivery_charge: number; invoicePaid: boolean; created_at: string; items: OrderItem[]
  }
  type OrderPaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other'
  const [orders, setOrders] = useState<ShopOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [invoiceDesign, setInvoiceDesign] = useState<InvoiceDesign>(DEFAULT_INVOICE_DESIGN)
  const [paymentOrder, setPaymentOrder] = useState<ShopOrder | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod | ''>('')
  const [paymentReference, setPaymentReference] = useState('')
  const [shareMessage, setShareMessage] = useState('')
  const [preparedOrderShare, setPreparedOrderShare] = useState<{
    orderId: string; blob: Blob; filename: string; title: string; text: string
  } | null>(null)

  async function load() {
    if (!supabase) {
      setLoading(false)
      setError('Supabase is not configured.')
      return
    }
    setLoading(true)
    const result = await supabase.from('public_shop_orders')
      .select('id,order_number,customer_name,customer_phone,status,subtotal,tax_total,grand_total,invoice_id,pickup_at,fulfillment_method,delivery_address,delivery_charge,created_at')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
    if (result.error) {
      setError(result.error.message)
      setLoading(false)
      return
    }
    const rows = result.data ?? []
    const orderIds = rows.map((order) => order.id)
    const itemResult = orderIds.length
      ? await supabase.from('public_shop_order_items')
        .select('id,order_id,product_name,variant_name,sku,quantity,unit_price,tax_rate,tax_amount,line_total')
        .eq('business_id', businessId)
        .in('order_id', orderIds)
      : { data: [], error: null }
    const invoiceIds = rows.flatMap((order) => order.invoice_id ? [order.invoice_id] : [])
    const invoiceResult = invoiceIds.length
      ? await supabase.from('invoices').select('id,status').eq('business_id', businessId).in('id', invoiceIds)
      : { data: [], error: null }
    if (itemResult.error || invoiceResult.error) {
      setError(itemResult.error?.message ?? invoiceResult.error?.message ?? '')
    } else {
      const itemsByOrder = new Map<string, OrderItem[]>()
      for (const item of itemResult.data ?? []) {
        const orderItems = itemsByOrder.get(item.order_id) ?? []
        orderItems.push(item as OrderItem)
        itemsByOrder.set(item.order_id, orderItems)
      }
      const paidInvoiceIds = new Set((invoiceResult.data ?? [])
        .filter((invoice) => invoice.status === 'paid')
        .map((invoice) => invoice.id))
      setOrders(rows.map((order) => ({
        ...order,
        status: order.status as ShopOrder['status'],
        invoicePaid: order.invoice_id ? paidInvoiceIds.has(order.invoice_id) : false,
        items: itemsByOrder.get(order.id) ?? [],
      })) as ShopOrder[])
      setError('')
    }
    setLoading(false)
  }

  useEffect(() => { void load() }, [businessId])

  useEffect(() => {
    if (!supabase) return
    void supabase.from('invoice_templates')
      .select('template')
      .eq('business_id', businessId)
      .eq('is_default', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: resultError }) => {
        if (resultError) {
          setError(resultError.message)
          return
        }
        if (data) setInvoiceDesign(parseInvoiceDesign(data.template))
      })
  }, [businessId])

  async function updateStatus(order: ShopOrder, status: 'accepted' | 'ready' | 'cancelled') {
    if (!supabase) return
    setBusyOrderId(order.id)
    setError('')
    const result = await supabase.from('public_shop_orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', order.id)
      .eq('business_id', businessId)
    if (result.error) setError(result.error.message)
    await load()
    setBusyOrderId(null)
  }

  function getWhatsAppPhone(phone: string) {
    const digits = phone.replace(/\D/g, '')
    if (digits.length === 10) return `91${digits}`
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
    if (digits.length >= 11 && digits.length <= 15) return digits
    return ''
  }

  function sendPickupConfirmation(order: ShopOrder) {
    const whatsappPhone = getWhatsAppPhone(order.customer_phone)
    if (!whatsappPhone) {
      setShareMessage('This order does not have a valid customer mobile number for WhatsApp.')
      return
    }

    const shopLabel = businessName || 'NammaDukaan'
    const productLines = order.items.map((item) =>
      `• ${item.product_name} — ${item.variant_name} × ${item.quantity}: ${money(Number(item.line_total), language)}`
    ).join('\n')
    const message = [
      `*${shopLabel} - Order ${order.order_number}*`,
      '',
      'Your order:',
      productLines,
      '',
      `*Total payable: ${money(Number(order.grand_total), language)}*`,
      ...(order.fulfillment_method === 'delivery' && order.delivery_address ? [`*Delivery address: ${order.delivery_address}*`] : []),
      ...(order.pickup_at ? [`*Requested pickup: ${new Date(order.pickup_at).toLocaleTimeString(localeForLanguage(language), { hour: 'numeric', minute: '2-digit' })}*`] : []),
      '',
      '*Reply DONE* to confirm. The shop will then prepare your order.',
    ].join('\n')

    const whatsappUrl = new URL(`https://wa.me/${whatsappPhone}`)
    whatsappUrl.searchParams.set('text', message)
    window.open(whatsappUrl.toString(), '_blank', 'noopener,noreferrer')
    setShareMessage(order.fulfillment_method === 'delivery'
      ? 'WhatsApp confirmation is ready to send. After the customer replies DONE, mark the order ready for delivery here.'
      : 'WhatsApp confirmation is ready to send. After the customer replies DONE, mark the order ready for pickup here.')
  }

  async function getInvoicePdfData(invoiceId: string): Promise<InvoicePdfData | null> {
    if (!supabase) return null
    const [invoiceResult, itemResult, paymentResult] = await Promise.all([
      supabase.from('invoices')
        .select('invoice_number,customer_name,customer_phone,subtotal,discount_total,tax_total,grand_total,status,created_at,business_snapshot,invoice_snapshot')
        .eq('business_id', businessId)
        .eq('id', invoiceId)
        .single(),
      supabase.from('invoice_items')
        .select('product_name,variant_name,sku,quantity,unit_price,discount_amount,tax_rate,tax_amount,line_total')
        .eq('business_id', businessId)
        .eq('invoice_id', invoiceId),
      supabase.from('payments')
        .select('payment_method,status,amount')
        .eq('business_id', businessId)
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: false })
        .limit(1),
    ])
    if (invoiceResult.error || itemResult.error || paymentResult.error) {
      setError(invoiceResult.error?.message ?? itemResult.error?.message ?? paymentResult.error?.message ?? t('Could not load invoice.'))
      return null
    }
    const invoice = invoiceResult.data
    const payment = paymentResult.data?.[0]
    const snapshot = invoice.business_snapshot as InvoicePdfData['business']
    const invoiceSnapshot = invoice.invoice_snapshot as { design?: unknown } | null
    return {
      business: snapshot,
      invoiceNumber: invoice.invoice_number,
      date: invoice.created_at,
      customerName: invoice.customer_name,
      customerPhone: invoice.customer_phone,
      items: (itemResult.data ?? []) as InvoiceLine[],
      subtotal: Number(invoice.subtotal),
      discount: Number(invoice.discount_total),
      tax: Number(invoice.tax_total),
      total: Number(invoice.grand_total),
      paymentMethod: payment?.payment_method ?? 'other',
      paymentStatus: payment?.status ?? invoice.status,
      amountReceived: Number(payment?.amount ?? 0),
      change: 0,
      design: parseInvoiceDesign(invoiceSnapshot?.design ?? invoiceDesign),
    }
  }

  async function printThermalInvoice(order: ShopOrder) {
    if (!order.invoice_id) return
    const printWindow = window.open('about:blank', '_blank')
    if (!printWindow) {
      setError('Allow pop-ups to print this invoice.')
      return
    }

    setBusyOrderId(order.id)
    setError('')
    const data = await getInvoicePdfData(order.invoice_id)
    if (!data) {
      printWindow.close()
      setBusyOrderId(null)
      return
    }

    const design = invoiceDesign
    const escapeHtml = (value: string) => value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
    const text = (value: string | null | undefined) => escapeHtml(value ?? '')
    const lineRows = data.items.map((item) => `
      <article class="item">
        <div class="row"><strong>${text(item.product_name)}</strong><strong>${money(Number(item.line_total), language)}</strong></div>
        <small>${text(item.variant_name)} · ${item.quantity} × ${money(Number(item.unit_price), language)} · Tax ${Number(item.tax_rate)}%</small>
      </article>
    `).join('')
    const summaryRows = [
      `<div class="row"><span>Subtotal</span><span>${money(data.subtotal, language)}</span></div>`,
      ...(data.discount > 0 ? [`<div class="row"><span>Discount</span><span>− ${money(data.discount, language)}</span></div>`] : []),
      `<div class="row"><span>Tax</span><span>${money(data.tax, language)}</span></div>`,
      `<div class="row total"><strong>Total payable</strong><strong>${money(data.total, language)}</strong></div>`,
    ].join('')

    printWindow.onafterprint = () => printWindow.close()
    printWindow.onload = () => {
      printWindow.focus()
      printWindow.print()
      setBusyOrderId(null)
    }
    printWindow.document.open()
    printWindow.document.write(`<!doctype html>
      <html><head><meta charset="utf-8"><title>${text(data.invoiceNumber)}</title>
      <style>
        @page{size:${design.thermalWidthMm}mm ${design.thermalLengthMm}mm;margin:0}
        *{box-sizing:border-box}
        html,body{width:${design.thermalWidthMm}mm;margin:0;padding:0}
        body{padding:4mm;color:#111;font:10px/1.4 Arial,sans-serif}
        h1{margin:0 0 2mm;font-size:16px;text-align:center}
        p{margin:1mm 0;text-align:center;overflow-wrap:anywhere}
        .title{margin-top:3mm;font-weight:bold}
        .rule{margin:3mm 0;border-top:1px dashed #555}
        .row{display:flex;justify-content:space-between;gap:3mm}
        .row strong,.row span{overflow-wrap:anywhere}
        .item{padding:2mm 0;border-bottom:1px dashed #bbb}
        .item small{display:block;margin-top:1mm;color:#333}
        .total{margin-top:2mm;padding-top:2mm;border-top:1px solid #222;font-size:12px}
        footer{margin-top:4mm;text-align:center;overflow-wrap:anywhere}
        footer small{display:block;margin-top:2mm}
        @media screen{body{margin:0 auto;border:1px solid #ddd}}
      </style></head><body>
        <h1>${text(data.business.name || 'Your business')}</h1>
        ${data.business.address ? `<p>${text(data.business.address)}</p>` : ''}
        ${data.business.phone ? `<p>${text(data.business.phone)}</p>` : ''}
        ${design.showGst && data.business.gstin ? `<p>GSTIN: ${text(data.business.gstin)}</p>` : ''}
        <div class="rule"></div>
        <p class="title">${text(design.title || 'INVOICE')}</p>
        <p>${text(data.invoiceNumber)}</p>
        <p>${text(new Date(data.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}</p>
        ${design.showCustomer ? `<p>${text(data.customerName || 'Walk-in customer')}${data.customerPhone ? `<br>${text(data.customerPhone)}` : ''}</p>` : ''}
        <div class="rule"></div>
        ${lineRows}
        <section>${summaryRows}</section>
        <div class="rule"></div>
        <p>${text(data.paymentMethod.replace('_', ' ').toUpperCase())} · ${text(data.paymentStatus.toUpperCase())}</p>
        <footer>${text(design.thankYou || 'Thank you for your business.')}${design.terms ? `<small>${text(design.terms)}</small>` : ''}</footer>
      </body></html>`)
    printWindow.document.close()
  }

  async function downloadInvoice(invoiceId: string) {
    const data = await getInvoicePdfData(invoiceId)
    if (data) downloadInvoicePdf(data)
  }

  async function prepareOrderInvoiceForShare(order: ShopOrder) {
    const phoneDigits = order.customer_phone.replace(/\D/g, '')
    const whatsappPhone = phoneDigits.length === 10
      ? `91${phoneDigits}`
      : phoneDigits.length === 11 && phoneDigits.startsWith('0')
        ? `91${phoneDigits.slice(1)}`
        : phoneDigits.length >= 11 && phoneDigits.length <= 15
          ? phoneDigits
          : ''
    if (!whatsappPhone) {
      setShareMessage('This order does not have a valid customer mobile number for WhatsApp.')
      return
    }

    setBusyOrderId(order.id)
    setError('')
    setShareMessage('')
    try {
      const data = order.invoice_id ? await getInvoicePdfData(order.invoice_id) : null
      if (!data) return

      const message = `Invoice ${data.invoiceNumber} from ${data.business.name || businessName}\nTotal: ${money(data.total, language)}\nPayment status: ${data.paymentStatus}`
      const filename = `invoice-${data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`
      setPreparedOrderShare({
        orderId: order.id,
        blob: createInvoicePdfBlob(data),
        filename,
        title: `Invoice ${data.invoiceNumber}`,
        text: message,
      })
      setShareMessage('PDF ready. Tap Share PDF to WhatsApp, then choose WhatsApp and the customer.')
    } catch (prepareError) {
      setError(prepareError instanceof Error ? `Could not prepare the invoice: ${prepareError.message}` : 'Could not prepare the invoice for WhatsApp.')
    } finally {
      setBusyOrderId(null)
    }
  }

  async function sharePreparedOrderInvoice(order: ShopOrder) {
    const prepared = preparedOrderShare
    if (!prepared || prepared.orderId !== order.id) return
    if (typeof File !== 'undefined') {
      const file = new File([prepared.blob], prepared.filename, { type: 'application/pdf' })
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        setBusyOrderId(order.id)
        try {
          await navigator.share({ files: [file], title: prepared.title, text: prepared.text })
          setShareMessage('Choose WhatsApp in the share sheet, then select the customer to send the attached PDF.')
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === 'AbortError') {
            setShareMessage('PDF sharing was cancelled.')
          } else {
            setError(shareError instanceof Error ? `Could not share the invoice: ${shareError.message}` : 'Could not share the invoice PDF.')
          }
        } finally {
          setBusyOrderId(null)
        }
        return
      }
    }

    const phoneDigits = order.customer_phone.replace(/\D/g, '')
    const whatsappPhone = phoneDigits.length === 10
      ? `91${phoneDigits}`
      : phoneDigits.length === 11 && phoneDigits.startsWith('0')
        ? `91${phoneDigits.slice(1)}`
        : phoneDigits.length >= 11 && phoneDigits.length <= 15
          ? phoneDigits
          : ''
    if (!whatsappPhone) {
      setShareMessage('This order does not have a valid customer mobile number for WhatsApp.')
      return
    }
    const whatsappUrl = new URL(`https://wa.me/${whatsappPhone}`)
    whatsappUrl.searchParams.set('text', prepared.text)
    window.open(whatsappUrl.toString(), '_blank', 'noopener,noreferrer')
    const downloadUrl = URL.createObjectURL(prepared.blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = prepared.filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
    setShareMessage('This browser cannot share PDF files directly. The customer’s WhatsApp conversation is open and the PDF was downloaded for manual attachment.')
  }

  async function createInvoice(order: ShopOrder) {
    if (!supabase) return
    setBusyOrderId(order.id)
    setError('')
    const { error: resultError } = await supabase.rpc('create_invoice_for_public_shop_order', {
      target_order_id: order.id,
    })
    if (resultError) {
      setError(resultError.message)
      setBusyOrderId(null)
      return
    }
    await load()
    setBusyOrderId(null)
  }

  async function confirmOrderPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !paymentOrder || !paymentMethod) return
    setBusyOrderId(paymentOrder.id)
    setError('')
    const { error: resultError } = await supabase.rpc('confirm_public_shop_order_payment', {
      target_order_id: paymentOrder.id,
      payment_method: paymentMethod,
      payment_reference: paymentReference.trim() || null,
    })
    if (resultError) {
      setError(resultError.message)
      setBusyOrderId(null)
      return
    }
    setPaymentOrder(null)
    setPaymentMethod('')
    setPaymentReference('')
    await load()
    setBusyOrderId(null)
  }

  return <div className="module-page">
    <div className="module-header"><div><p className="eyebrow muted">{t('CUSTOMER ORDERS')}</p><h1>{t('Orders')}</h1><p>{t('Review customer orders and prepare their invoices.')}</p></div><button className="button button-secondary" onClick={() => void load()}><Download size={14} /> {t('Refresh')}</button></div>
    {error && <div className="form-message form-error" role="alert">{error}</div>}
    {shareMessage && <div className="form-message form-success" role="status">{shareMessage}</div>}
    {loading ? <div className="table-loading">{t('Loading orders…')}</div> : orders.length === 0 ? <div className="table-empty"><ShoppingBag size={24} /><strong>{t('No customer orders yet')}</strong><span>{t('Orders placed through your shop QR code will appear here.')}</span></div> : (
      <div className="customer-orders-list">{orders.map((order) => (
        <article className="customer-order-card" key={order.id}>
          <header className="customer-order-header">
            <div><p className="eyebrow muted">{t('Order')} {order.order_number}</p><h2>{order.customer_name}</h2><a href={`tel:${order.customer_phone}`}>{order.customer_phone}</a></div>
            <div className="customer-order-meta"><span className={`status-pill ${order.status === 'cancelled' ? 'void' : order.invoicePaid || order.status === 'ready' ? 'paid' : 'pending'}`}>{t(order.status)}</span><span className="order-fulfillment-tag">{order.fulfillment_method === 'delivery' ? t('Delivery') : t('Manual pickup')}{order.fulfillment_method === 'delivery' && Number(order.delivery_charge) > 0 ? ` · ${money(Number(order.delivery_charge), language)}` : ''}</span>{order.invoicePaid && <span className="status-pill paid">{t('Payment confirmed')}</span>}<time>{new Date(order.created_at).toLocaleString(localeForLanguage(language), { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
          </header>
          {order.fulfillment_method === 'delivery' && order.delivery_address
            ? <div className="customer-order-delivery"><strong>{t('Delivery address')}</strong><span>{order.delivery_address}</span></div>
            : order.pickup_at && <div className="customer-order-pickup"><Clock3 size={15} /><span><strong>{t('Requested pickup')}</strong><time>{new Date(order.pickup_at).toLocaleTimeString(localeForLanguage(language), { hour: 'numeric', minute: '2-digit' })}</time></span></div>}
          <div className="customer-order-items">{order.items.map((item) => <div key={item.id}><span><strong>{item.product_name}</strong><small>{item.variant_name} · {item.quantity} × {money(Number(item.unit_price), language)}</small></span><b>{money(Number(item.line_total), language)}</b></div>)}</div>
          <div className="customer-order-total"><span>{t('Total payable')}</span><strong>{money(Number(order.grand_total), language)}</strong></div>
          <footer className="customer-order-actions">
            {order.status === 'pending' && <><button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, 'cancelled')}>{t('Decline order')}</button><button className="button button-primary" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, 'accepted')}><Check size={14} /> {t('Accept order')}</button></>}
            {order.status === 'accepted' && <><button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, 'cancelled')}>{t('Cancel order')}</button><button className="button button-whatsapp" onClick={() => sendPickupConfirmation(order)}><MessageCircle size={14} /> WhatsApp confirmation</button><button className="button button-primary" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, 'ready')}><Check size={14} /> {order.fulfillment_method === 'delivery' ? t('Mark ready for delivery') : t('Mark ready for pickup')}</button><button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void createInvoice(order)}><Check size={14} /> {busyOrderId === order.id ? t('Preparing…') : t('Create invoice')}</button></>}
            {order.status === 'ready' && <><button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void updateStatus(order, 'cancelled')}>{t('Cancel order')}</button><button className="button button-whatsapp" onClick={() => sendPickupConfirmation(order)}><MessageCircle size={14} /> WhatsApp confirmation</button><button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void createInvoice(order)}><Check size={14} /> {busyOrderId === order.id ? t('Preparing…') : t('Create invoice')}</button><button className="button button-primary" disabled={busyOrderId === order.id} onClick={() => { setPaymentOrder(order); setPaymentMethod(''); setPaymentReference('') }}><Check size={14} /> {t('Confirm payment')}</button></>}
            {order.status === 'invoiced' && order.invoice_id && <>{invoiceDesign.printMode === 'thermal' && <button className="button button-secondary" disabled={busyOrderId === order.id} onClick={() => void printThermalInvoice(order)}><Printer size={14} /> {t('Print invoice')}</button>}<button className="button button-secondary" onClick={() => void downloadInvoice(order.invoice_id!)}><Download size={14} /> {t('Download invoice')}</button><button className="button button-whatsapp" disabled={busyOrderId === order.id} onClick={() => preparedOrderShare?.orderId === order.id ? void sharePreparedOrderInvoice(order) : void prepareOrderInvoiceForShare(order)}><MessageCircle size={14} /> {busyOrderId === order.id ? t(preparedOrderShare?.orderId === order.id ? 'Sharing…' : 'Preparing…') : t(preparedOrderShare?.orderId === order.id ? 'Share PDF to WhatsApp' : 'WhatsApp')}</button>{!order.invoicePaid && <button className="button button-primary" disabled={busyOrderId === order.id} onClick={() => { setPaymentOrder(order); setPaymentMethod(''); setPaymentReference('') }}><Check size={14} /> {t('Confirm payment')}</button>}</>}
          </footer>
        </article>
      ))}</div>
    )}
    {paymentOrder && <div className="modal-layer payment-confirmation-layer">
      <button type="button" className="modal-backdrop" aria-label={t('Cancel')} disabled={busyOrderId === paymentOrder.id} onClick={() => setPaymentOrder(null)} />
      <form className="editor-modal order-payment-modal" onSubmit={(event) => void confirmOrderPayment(event)}>
        <header><div><p className="eyebrow muted">{t('Order')} {paymentOrder.order_number}</p><h2>{t('Confirm payment')}</h2></div><button type="button" className="icon-button" aria-label={t('Cancel')} onClick={() => setPaymentOrder(null)}>×</button></header>
        <div className="order-payment-content">
          <p>{t('Confirm only after you have received and verified the payment.')}</p>
          <strong>{money(Number(paymentOrder.grand_total), language)}</strong>
          <label>{t('Payment method')}<select required value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as OrderPaymentMethod | '')}><option value="">{t('Select payment method')}</option><option value="cash">{t('Cash')}</option><option value="upi">{t('UPI')}</option><option value="card">{t('Card')}</option><option value="bank_transfer">{t('Bank transfer')}</option><option value="other">{t('Other')}</option></select></label>
          <label>{t('Payment reference')} <span className="optional-label">{t('Optional')}</span><input value={paymentReference} maxLength={150} onChange={(event) => setPaymentReference(event.target.value)} /></label>
        </div>
        <footer><button type="button" className="button button-secondary" disabled={busyOrderId === paymentOrder.id} onClick={() => setPaymentOrder(null)}>{t('Cancel')}</button><button className="button button-primary" type="submit" disabled={!paymentMethod || busyOrderId === paymentOrder.id}>{busyOrderId === paymentOrder.id ? t('Processing…') : t('Confirm payment')}</button></footer>
      </form>
    </div>}
  </div>
}

export function CustomersPage({ businessId }: ModuleProps) {
  const { language, t } = useLanguage()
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
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">{t('RELATIONSHIPS')}</p><h1>{t('Customers')}</h1><p>{t('People who make your business run.')}</p></div></div><div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search name or phone')} /></div></div><div className="data-card"><table><thead><tr><th>{t('Customer')}</th><th>{t('Phone')}</th><th>{t('Email')}</th><th>{t('Added')}</th></tr></thead><tbody>{loading ? <tr><td colSpan={4}><div className="table-loading">{t('Loading customers…')}</div></td></tr> : visible.length === 0 ? <tr><td colSpan={4}><div className="table-empty"><Users size={24} /><strong>{t('No customers found')}</strong><span>{t('Customers are added when you enter details at checkout.')}</span></div></td></tr> : visible.map((customer) => <tr key={customer.id}><td><strong>{customer.name || t('Walk-in customer')}</strong></td><td>{customer.phone}</td><td>{customer.email || '—'}</td><td>{new Date(customer.created_at).toLocaleDateString(localeForLanguage(language))}</td></tr>)}</tbody></table></div></div>
}

export function TransactionsPage({ businessId }: ModuleProps) {
  const { language, t } = useLanguage()
  type Invoice = {
    id: string; invoice_number: string; customer_name: string | null; customer_phone: string | null;
    grand_total: number; subtotal: number; discount_total: number; tax_total: number;
    status: string; created_at: string;
    business_snapshot: { name?: string; address?: string | null; phone?: string | null; gstin?: string | null; logo_url?: string | null };
    invoice_snapshot: { design?: unknown } | null
    payments: { payment_method: string; status: string; amount: number }[] | null;
  }
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('invoices').select('id,invoice_number,customer_name,customer_phone,grand_total,subtotal,discount_total,tax_total,status,created_at,business_snapshot,invoice_snapshot,payments(payment_method,status,amount)').eq('business_id', businessId).order('created_at', { ascending: false }).then(({ data, error }) => {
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
      design: parseInvoiceDesign(invoice.invoice_snapshot?.design),
    }, printWindow)
  }

  const visible = invoices.filter((invoice) => `${invoice.invoice_number} ${invoice.customer_name ?? ''} ${invoice.customer_phone ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">{t('MONEY IN')}</p><h1>{t('Transactions')}</h1><p>{t('Search and manage completed bills.')}</p></div></div><div className="module-toolbar"><div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search invoice or customer')} /></div><button className="module-filter"><Download size={14} /> {t('Export CSV')}</button></div><div className="data-card"><table><thead><tr><th>{t('Invoice')}</th><th>{t('Customer')}</th><th>{t('Date')}</th><th>{t('Payment')}</th><th>{t('Total')}</th><th>{t('Status')}</th><th /></tr></thead><tbody>{loading ? <tr><td colSpan={7}><div className="table-loading">{t('Loading transactions…')}</div></td></tr> : visible.length === 0 ? <tr><td colSpan={7}><div className="table-empty"><ShoppingBag size={24} /><strong>{t('No bills found')}</strong><span>{t('Completed bills will stay here permanently.')}</span></div></td></tr> : visible.map((invoice) => <tr key={invoice.id}><td><strong>{invoice.invoice_number}</strong></td><td>{invoice.customer_name || t('Walk-in customer')}<small className="table-subtext">{invoice.customer_phone || '—'}</small></td><td>{new Date(invoice.created_at).toLocaleString(localeForLanguage(language), { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{invoice.payments?.[0]?.payment_method || '—'}</td><td>{money(invoice.grand_total, language)}</td><td><span className={`status-pill ${invoice.status}`}>{t(invoice.status)}</span></td><td><div className="row-actions"><button onClick={() => void download(invoice)} aria-label={`${t('Download')} ${invoice.invoice_number}`}><Download size={14} /></button><button aria-label={`${t('Print')} ${invoice.invoice_number}`} onClick={() => void download(invoice, true)}><Printer size={14} /></button></div></td></tr>)}</tbody></table></div></div>
}

export function ReportsPage({ businessId }: ModuleProps) {
  const { language, t } = useLanguage()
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
  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">{t('INSIGHTS')}</p><h1>{t('Reports')}</h1><p>{t('Understand sales, tax, discounts and revenue.')}</p></div><button className="button button-secondary" onClick={() => {
    const csv = ['metric,amount',`gross_sales,${gross}`,`discounts,${discounts}`,`tax,${taxes}`,`net_revenue,${net}`].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'nammadukaan-report.csv'
    link.click()
  }}><Download size={15} /> {t('Export CSV')}</button></div>{loading ? <div className="table-loading">{t('Loading reports…')}</div> : <><div className="report-grid"><article><span>{t('Gross sales')}</span><strong>{money(gross, language)}</strong></article><article><span>{t('Discounts')}</span><strong>{money(discounts, language)}</strong></article><article><span>{t('Tax collected')}</span><strong>{money(taxes, language)}</strong></article><article><span>{t('Net revenue')}</span><strong>{money(net, language)}</strong></article></div><div className="report-chart-card"><header><div><h2>{t('Sales by invoice')}</h2><p>{t('Recorded transaction values')}</p></div><BarChart3 size={18} /></header><div className="simple-bars">{invoices.slice(-12).map((invoice, index) => <div key={index}><span style={{ height: `${Math.max(8, Number(invoice.grand_total) / Math.max(...invoices.map((entry) => Number(entry.grand_total)), 1) * 100)}%` }} /><small>{new Date(invoice.created_at).getDate()}</small></div>)}</div></div></>}</div>
}

export function SettingsPage({ businessId, businessName, businessType = 'retail' }: ModuleProps) {
  const { t } = useLanguage()
  const [activeSettingsSection, setActiveSettingsSection] = useState('settings-business-profile')
  const [name, setName] = useState(businessName)
  const [shopBusinessType, setShopBusinessType] = useState(businessType)
  const [customBusinessType, setCustomBusinessType] = useState('')
  const [address, setAddress] = useState('')
  const [openingTime, setOpeningTime] = useState('')
  const [closingTime, setClosingTime] = useState('')
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [phone, setPhone] = useState('')
  const [gstin, setGstin] = useState('')
  const [shareDescription, setShareDescription] = useState('')
  const [shareImageUrl, setShareImageUrl] = useState('')
  const [shareLogoFile, setShareLogoFile] = useState<File | null>(null)
  const [shareLogoPreview, setShareLogoPreview] = useState('')
  const [shareEnabled, setShareEnabled] = useState(false)
  const [deliveryEnabled, setDeliveryEnabled] = useState(false)
  const [deliveryCharge, setDeliveryCharge] = useState('0')
  const [upiId, setUpiId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [invoiceDesign, setInvoiceDesign] = useState<InvoiceDesign>(DEFAULT_INVOICE_DESIGN)
  const [invoiceTemplateId, setInvoiceTemplateId] = useState<string | null>(null)
  const [invoiceBusy, setInvoiceBusy] = useState(false)
  const [invoiceMessage, setInvoiceMessage] = useState('')
  const [shareSettingsSaved, setShareSettingsSaved] = useState(false)
  const [qrMessage, setQrMessage] = useState('')
  const shareUrl = `${window.location.origin}/shop/${businessId}`

  useEffect(() => {
    if (!shareLogoFile) {
      setShareLogoPreview('')
      return
    }
    const previewUrl = URL.createObjectURL(shareLogoFile)
    setShareLogoPreview(previewUrl)
    return () => URL.revokeObjectURL(previewUrl)
  }, [shareLogoFile])

  useEffect(() => {
    if (!supabase) return
    void supabase.from('businesses').select('name,business_type,custom_business_type,address,state,district,phone,gstin,share_description,share_image_url,share_enabled,delivery_enabled,delivery_charge,opening_time,closing_time').eq('id', businessId).maybeSingle().then(({ data }) => {
      if (data) {
        setName(data.name)
        setShopBusinessType(data.custom_business_type ? 'custom' : data.business_type ?? businessType)
        setCustomBusinessType(data.custom_business_type ?? '')
        setAddress(data.address ?? '')
        setOpeningTime(data.opening_time?.slice(0, 5) ?? '')
        setClosingTime(data.closing_time?.slice(0, 5) ?? '')
        setState(data.state ?? (data.district ? 'Tamil Nadu' : ''))
        setDistrict(data.district ?? '')
        setPhone(data.phone ?? '')
        setGstin(data.gstin ?? '')
        setShareDescription(data.share_description ?? '')
        setShareImageUrl(data.share_image_url ?? '')
        setShareEnabled(data.share_enabled ?? false)
        setDeliveryEnabled(data.delivery_enabled ?? false)
        setDeliveryCharge(String(data.delivery_charge ?? 0))
        setShareSettingsSaved(true)
      }
    })
    void supabase.from('invoice_templates')
      .select('id,template')
      .eq('business_id', businessId)
      .eq('is_default', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setInvoiceMessage(error.message)
          return
        }
        if (data) {
          setInvoiceTemplateId(data.id)
          setInvoiceDesign(parseInvoiceDesign(data.template))
        }
      })
  }, [businessId])

  useEffect(() => {
    const sectionIds = ['settings-business-profile', 'settings-invoice', 'settings-public-sharing', 'settings-upi', 'settings-delivery']
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null)
    if (!sections.length) return

    const observer = new IntersectionObserver((entries) => {
      const visibleSections = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visibleSections[0]) setActiveSettingsSection(visibleSections[0].target.id)
    }, { rootMargin: '-90px 0px -65% 0px', threshold: 0 })

    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const tamilNadu = isTamilNaduState(state)
    if (shopBusinessType === 'custom' && !customBusinessType.trim()) {
      setMessage('Describe your business type.')
      return
    }
    if (tamilNadu && !district) {
      setMessage('Select your district.')
      return
    }
    if (Boolean(openingTime) !== Boolean(closingTime) || (openingTime && closingTime && openingTime >= closingTime)) {
      setMessage('Enter valid shop opening and closing times.')
      return
    }
    const parsedDeliveryCharge = Number(deliveryCharge)
    if (!Number.isFinite(parsedDeliveryCharge) || parsedDeliveryCharge < 0 || parsedDeliveryCharge > 999999) {
      setMessage('Enter a valid delivery charge.')
      return
    }
    setBusy(true)
    setMessage('')
    let imageUrl = shareImageUrl.trim() || null
    if (shareLogoFile) {
      const extension = shareLogoFile.type === 'image/jpeg' ? 'jpg' : shareLogoFile.type.split('/')[1]
      const filePath = `${businessId}/shop-logo.${extension}`
      const { error: uploadError } = await supabase.storage.from('shop-logos').upload(filePath, shareLogoFile, {
        cacheControl: '3600',
        contentType: shareLogoFile.type,
        upsert: true,
      })
      if (uploadError) {
        setMessage(`Logo upload failed: ${uploadError.message}`)
        setBusy(false)
        return
      }
      const { data: publicUrl } = supabase.storage.from('shop-logos').getPublicUrl(filePath)
      imageUrl = publicUrl.publicUrl
    }
    const { error } = await supabase.from('businesses').update({
      name, business_type: shopBusinessType === 'custom' ? 'other' : shopBusinessType,
      custom_business_type: shopBusinessType === 'custom' ? customBusinessType.trim() : null,
      address, state: tamilNadu ? 'Tamil Nadu' : state.trim(), district: tamilNadu ? district : null, phone, gstin,
      opening_time: openingTime || null, closing_time: closingTime || null,
      share_description: shareDescription.trim() || null,
      share_image_url: imageUrl,
      logo_url: imageUrl,
      share_enabled: shareEnabled,
      delivery_enabled: deliveryEnabled,
      delivery_charge: parsedDeliveryCharge,
    }).eq('id', businessId)
    if (error) {
      setMessage(error.message)
      setBusy(false)
      return
    }
    setShareImageUrl(imageUrl ?? '')
    setShareLogoFile(null)
    setShareSettingsSaved(true)

    const { error: paymentError } = await supabase.from('payment_methods').upsert({
        business_id: businessId, method: 'upi', label: 'UPI', is_enabled: Boolean(upiId),
        configuration: { upi_id: upiId },
      }, { onConflict: 'business_id,method' })
    setMessage(paymentError?.message ?? 'Business settings saved.')
    setBusy(false)
  }

  async function saveInvoiceDesign() {
    if (!supabase) return
    if (invoiceDesign.printMode === 'thermal'
      && (!Number.isInteger(invoiceDesign.thermalLengthMm) || invoiceDesign.thermalLengthMm < 100 || invoiceDesign.thermalLengthMm > 500)) {
      setInvoiceMessage('Receipt length must be between 100 and 500 mm.')
      return
    }
    setInvoiceBusy(true)
    setInvoiceMessage('')

    const templatePayload = {
      business_id: businessId,
      name: 'Default invoice design',
      template: invoiceDesign,
      is_default: true,
      updated_at: new Date().toISOString(),
    }
    let result
    if (invoiceTemplateId) {
      result = await supabase.from('invoice_templates')
        .update(templatePayload)
        .eq('business_id', businessId)
        .eq('id', invoiceTemplateId)
        .select('id')
        .single()
    } else {
      result = await supabase.from('invoice_templates')
        .insert(templatePayload)
        .select('id')
        .single()
    }

    if (result.error) {
      setInvoiceMessage(result.error.message)
    } else {
      setInvoiceTemplateId(result.data.id)
      setInvoiceMessage('Invoice design saved. New bills will use these settings.')
    }
    setInvoiceBusy(false)
  }

  function downloadShopQr(format: 'png' | 'jpeg') {
    const svg = document.querySelector<SVGSVGElement>('#shop-order-qr svg')
    if (!svg) return
    setQrMessage('')

    const exportSvg = svg.cloneNode(true) as SVGSVGElement
    exportSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    const svgUrl = URL.createObjectURL(new Blob(
      [new XMLSerializer().serializeToString(exportSvg)],
      { type: 'image/svg+xml;charset=utf-8' },
    ))
    const image = new Image()
    image.onload = () => {
      const size = 1200
      const qrSize = 1000
      const headerHeight = 180
      const footerHeight = 150
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = headerHeight + qrSize + footerHeight
      const context = canvas.getContext('2d')
      if (!context) {
        URL.revokeObjectURL(svgUrl)
        setQrMessage(t('QR image could not be generated. Please try again.'))
        return
      }
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      const shopName = name.trim() || t('Your shop name')
      let titleFontSize = 56
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      do {
        context.font = `700 ${titleFontSize}px Arial, sans-serif`
        if (context.measureText(shopName).width <= size - 96) break
        titleFontSize -= 2
      } while (titleFontSize > 18)
      context.fillStyle = '#263b2d'
      context.fillText(shopName, size / 2, headerHeight / 2, size - 96)
      context.drawImage(image, (size - qrSize) / 2, headerHeight, qrSize, qrSize)
      context.fillStyle = '#176745'
      context.font = '700 42px Arial, sans-serif'
      context.fillText('NammaDukaan', size / 2, headerHeight + qrSize + footerHeight / 2)
      URL.revokeObjectURL(svgUrl)
      canvas.toBlob((blob) => {
        if (!blob) {
          setQrMessage(t('QR image could not be generated. Please try again.'))
          return
        }
        const downloadUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = downloadUrl
        link.download = `${name.trim().replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'shop'}-order-qr.${format === 'jpeg' ? 'jpg' : 'png'}`
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
      }, format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.96)
    }
    image.onerror = () => {
      URL.revokeObjectURL(svgUrl)
      setQrMessage(t('QR image could not be generated. Please try again.'))
    }
    image.src = svgUrl
  }

  const invoicePreviewStyle = {
    '--invoice-primary': invoiceDesign.primaryColor,
    '--invoice-accent': invoiceDesign.accentColor,
  } as CSSProperties

  return <div className="module-page"><div className="module-header"><div><p className="eyebrow muted">{t('BUSINESS')}</p><h1>{t('Settings')}</h1><p>{t('Keep your shop and invoice details accurate.')}</p></div></div>
    <nav className="settings-nav" aria-label={t('Settings sections')}>
      {[
        ['settings-business-profile', t('Business profile')],
        ['settings-invoice', t('Invoice settings')],
        ['settings-public-sharing', t('Public sharing')],
        ['settings-upi', t('UPI settings')],
        ['settings-delivery', t('Delivery settings')],
      ].map(([id, label]) => <a key={id} href={`#${id}`} className={activeSettingsSection === id ? 'settings-nav-active' : ''} aria-current={activeSettingsSection === id ? 'location' : undefined}>{label}</a>)}
    </nav>
    <form className="settings-card" onSubmit={save}>
    <section className="settings-section" id="settings-business-profile"><h2>{t('Business profile')}</h2><div className="settings-grid"><label>{t('Business name')}<input value={name} onChange={(event) => { setName(event.target.value); setShareSettingsSaved(false) }} required /></label><label>{t('Business type')}<select value={shopBusinessType} onChange={(event) => setShopBusinessType(event.target.value)}><option value="retail">General retail</option><option value="grocery">Grocery & supermarket</option><option value="chicken">Chicken shop</option><option value="clothing">Clothing & fashion</option><option value="restaurant">Restaurant & café</option><option value="bakery">Bakery</option><option value="electronics">Electronics</option><option value="hardware">Hardware</option><option value="pharmacy">Pharmacy</option><option value="stationery">Stationery</option><option value="other">Other</option><option value="custom">Custom</option></select></label>{shopBusinessType === 'custom' && <label>{t('Describe your business')}<input value={customBusinessType} onChange={(event) => setCustomBusinessType(event.target.value)} placeholder="e.g. Pet supplies, mobile accessories" required maxLength={100} /></label>}<label>{t('State')}<input value={state} onChange={(event) => { setState(event.target.value); if (!isTamilNaduState(event.target.value)) setDistrict('') }} placeholder={t('Enter your state')} required maxLength={100} /></label>{isTamilNaduState(state) && <label>{t('District')}<select value={district} onChange={(event) => setDistrict(event.target.value)} required><option value="">{t('Select your district')}</option>{tamilNaduDistricts.map((districtName) => <option key={districtName} value={districtName}>{districtName}</option>)}</select></label>}<label>{t('Phone number')}<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label className="full-field">{t('Address')}<textarea value={address} onChange={(event) => setAddress(event.target.value)} /></label><label>{t('Shop opening time')}<input type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} /></label><label>{t('Shop closing time')}<input type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} /><small>{t('Set both times to show your business hours to customers.')}</small></label><label>GSTIN<input value={gstin} onChange={(event) => setGstin(event.target.value)} /></label></div></section>
    <section className="invoice-studio-section settings-section" id="settings-invoice"><div><h2>{t('Invoice settings')}</h2><p className="settings-help">{t('Customize how future invoices look. Business details come from your profile above.')}</p></div>
      <div className="invoice-studio-grid">
        <div className="invoice-studio-controls">
          <label>Primary color<input type="color" value={invoiceDesign.primaryColor} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, primaryColor: event.target.value })} /></label>
          <label>Accent color<input type="color" value={invoiceDesign.accentColor} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, accentColor: event.target.value })} /></label>
          <label className="full-field">{t('Invoice output')}<select value={invoiceDesign.printMode} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, printMode: event.target.value as InvoiceDesign['printMode'] })}><option value="standard">{t('Standard invoice generator')}</option><option value="thermal">{t('Thermal receipt printer')}</option></select></label>
          {invoiceDesign.printMode === 'thermal' && <>
            <label>{t('Thermal paper width')}<select value={invoiceDesign.thermalWidthMm} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, thermalWidthMm: Number(event.target.value) as InvoiceDesign['thermalWidthMm'] })}><option value={58}>58 mm</option><option value={80}>80 mm</option></select></label>
            <label>{t('Receipt length')}<div className="thermal-length-field"><input type="number" min={100} max={500} step={10} value={invoiceDesign.thermalLengthMm || ''} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, thermalLengthMm: Number(event.target.value) })} onBlur={() => setInvoiceDesign((current) => ({ ...current, thermalLengthMm: Math.min(500, Math.max(100, Math.round(current.thermalLengthMm || 100))) }))} /><span>mm</span></div></label>
            <p className="invoice-print-help full-field">{t('Pair the Bluetooth printer with your device, then select it in the system print dialog. Custom paper sizes depend on printer-driver support.')}</p>
          </>}
          <label>Invoice style<select value={invoiceDesign.layout} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, layout: event.target.value as InvoiceDesign['layout'] })}><option value="banner">Color banner</option><option value="classic">Classic stripe</option><option value="minimal">Minimal</option></select></label>
          <label>Invoice title<input value={invoiceDesign.title} maxLength={40} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, title: event.target.value })} placeholder="INVOICE" /></label>
          <label className="full-field">Thank-you message<input value={invoiceDesign.thankYou} maxLength={160} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, thankYou: event.target.value })} /></label>
          <label className="full-field">Terms and conditions<textarea value={invoiceDesign.terms} maxLength={500} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, terms: event.target.value })} placeholder="Optional invoice footer details" /></label>
          <label className="invoice-check"><input type="checkbox" checked={invoiceDesign.showCustomer} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, showCustomer: event.target.checked })} /> Show customer details</label>
          <label className="invoice-check"><input type="checkbox" checked={invoiceDesign.showGst} onChange={(event) => setInvoiceDesign({ ...invoiceDesign, showGst: event.target.checked })} /> Show GSTIN</label>
          <button type="button" className="button button-primary invoice-save-button" onClick={() => void saveInvoiceDesign()} disabled={invoiceBusy}>{invoiceBusy ? t('Saving design…') : t('Save invoice design')} <Check size={15} /></button>
          {invoiceMessage && <div className={invoiceMessage.includes('saved') ? 'form-message form-success' : 'form-message form-error'} role="status">{invoiceMessage}</div>}
        </div>
        <article className={`invoice-preview invoice-layout-${invoiceDesign.layout} invoice-studio-preview${invoiceDesign.printMode === 'thermal' ? ' invoice-thermal' : ''}`} style={{ ...invoicePreviewStyle, '--thermal-width-mm': `${invoiceDesign.thermalWidthMm}mm` } as CSSProperties}>
          <header className="invoice-preview-head"><div className="invoice-shop-mark">{name.slice(0, 1).toUpperCase() || 'S'}</div><div className="invoice-shop-details"><strong>{name || 'Your business'}</strong>{address && <span>{address}</span>}{phone && <span>{phone}</span>}{invoiceDesign.showGst && gstin && <span>GSTIN: {gstin}</span>}</div><div className="invoice-number"><span>{invoiceDesign.title || 'INVOICE'}</span><strong>INV-0001</strong><small>{new Date().toLocaleDateString('en-IN')}</small></div></header>
          {invoiceDesign.showCustomer && <section className="invoice-customer"><span>BILLED TO</span><strong>Sample customer</strong><small>98765 43210</small></section>}
          <div className="invoice-table-scroll"><table className="invoice-items-table"><thead>{invoiceDesign.printMode === 'thermal' ? <tr><th>Item</th><th>Qty</th><th>Amount</th></tr> : <tr><th>Item</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Amount</th></tr>}</thead><tbody><tr><td><strong>Sample product</strong><small>{invoiceDesign.printMode === 'thermal' ? '₹100.00 each · Tax 0%' : '1 unit'}</small></td><td>1</td>{invoiceDesign.printMode !== 'thermal' && <><td>₹100.00</td><td>0%</td></>}<td>₹100.00</td></tr></tbody></table></div>
          <section className="invoice-totals"><div><span>Subtotal</span><strong>₹100.00</strong></div><div><span>Tax</span><strong>₹0.00</strong></div><div className="invoice-grand-total"><span>Total payable</span><strong>₹100.00</strong></div></section>
          <footer className="invoice-preview-footer">{invoiceDesign.thankYou || 'Thank you for your business.'}{invoiceDesign.terms && <small>{invoiceDesign.terms}</small>}</footer>
        </article>
      </div>
    </section>
    <section className="shop-share-settings settings-section" id="settings-public-sharing"><div><h2>{t('Public sharing')}</h2><p className="settings-help">{t('Customers scan this QR to browse available products, add them to a cart, and place an order from your shop.')}</p></div>
      <div className="settings-grid"><label className="full-field">Shop description<textarea value={shareDescription} onChange={(event) => { setShareDescription(event.target.value); setShareSettingsSaved(false) }} maxLength={300} placeholder="Tell customers what makes your shop special." /><small>{shareDescription.length}/300 characters</small></label>
        <div className="full-field shop-logo-upload">
          <label htmlFor="shop-logo-file">Shop logo</label>
          <input id="shop-logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            if (file.size >= 2 * 1024 * 1024) {
              setMessage('Choose a logo image smaller than 2 MB.')
              event.target.value = ''
              return
            }
            if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
              setMessage('Choose a PNG, JPG, WEBP, or GIF image.')
              event.target.value = ''
              return
            }
            setMessage('')
            setShareLogoFile(file)
            setShareSettingsSaved(false)
          }} />
          <small>Choose an image from your device. The image must be under 2 MB. Customers see it on your public shop page.</small>
          {(shareLogoPreview || shareImageUrl) && <div className="shop-logo-preview"><img src={shareLogoPreview || shareImageUrl} alt="Shop logo preview" /><button type="button" className="button button-secondary" onClick={() => { setShareLogoFile(null); setShareImageUrl(''); setShareSettingsSaved(false) }}>Remove logo</button></div>}
        </div>
        <label className="share-enable"><input type="checkbox" checked={shareEnabled} onChange={(event) => { setShareEnabled(event.target.checked); setShareSettingsSaved(false) }} /><span><strong>{t('Enable customer ordering')}</strong><small>{t('Customers can view active products and submit orders. You can review each order in your workspace.')}</small></span></label>
      </div>
      <article className="shop-order-qr-card">
        <div className="shop-order-qr-copy"><span>{t('CUSTOMER ORDERING')}</span><h3>{name || t('Your shop name')}</h3><p>{shareDescription || t('Scan to browse products and place an order at the shop.')}</p></div>
        <div className="shop-order-qr-panel">
          {shareEnabled && shareSettingsSaved ? <div id="shop-order-qr" className="shop-order-qr"><strong>{name || t('Your shop name')}</strong><QRCodeSVG value={shareUrl} size={188} level="H" marginSize={3} /><span>NammaDukaan</span></div> : <div className="shop-order-qr-unavailable">{t('Enable customer ordering and save settings to create your QR code.')}</div>}
          <div className="shop-order-qr-downloads">
            <span>{t('DOWNLOAD QR AS')}</span>
            <button type="button" className="button button-secondary" onClick={() => downloadShopQr('png')} disabled={!shareEnabled || !shareSettingsSaved || busy}><Download size={14} /> PNG</button>
            <button type="button" className="button button-secondary" onClick={() => downloadShopQr('jpeg')} disabled={!shareEnabled || !shareSettingsSaved || busy}><Download size={14} /> JPEG</button>
          </div>
        </div>
      </article>
      {qrMessage && <div className="form-message form-error" role="alert">{qrMessage}</div>}
    </section>
    <section className="settings-section" id="settings-upi"><h2>{t('UPI settings')}</h2><div className="settings-grid"><label>UPI ID<input value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="shop@bank" /><small>{t('Used to form a customer payment QR. Display alone does not confirm payment.')}</small></label></div></section>
    <section className="settings-section" id="settings-delivery"><h2>{t('Delivery settings')}</h2><p className="settings-help">{t('Let customers choose delivery or manual pickup when ordering from your public shop.')}</p><div className="settings-grid"><label className="delivery-enable"><input type="checkbox" checked={deliveryEnabled} onChange={(event) => setDeliveryEnabled(event.target.checked)} /><span><strong>{t('Enable delivery')}</strong><small>{t('Customers can select delivery at checkout.')}</small></span></label>{deliveryEnabled && <label>{t('Delivery charge')}<div className="delivery-charge-field"><span>₹</span><input type="number" min="0" max="999999" step="0.01" value={deliveryCharge} onChange={(event) => setDeliveryCharge(event.target.value)} required /></div><small>{t('Added to the order total for delivery orders.')}</small></label>}</div></section>
    {message && <div className={message.includes('saved') ? 'form-message form-success' : 'form-message form-error'}>{message}</div>}
    <footer><button className="button button-primary" disabled={busy}>{busy ? t('Saving…') : t('Save settings')} <Check size={15} /></button></footer>
  </form></div>
}
