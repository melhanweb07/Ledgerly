import { jsPDF } from 'jspdf'
import { DEFAULT_INVOICE_DESIGN, parseInvoiceDesign, type InvoiceDesign } from './invoiceDesign'

export type InvoiceLine = {
  product_name: string
  variant_name: string | null
  sku: string | null
  quantity: number
  unit_price: number
  discount_amount: number
  tax_rate: number
  tax_amount: number
  line_total: number
}

export type InvoicePdfData = {
  business: { name?: string; address?: string | null; phone?: string | null; gstin?: string | null; logo_url?: string | null }
  invoiceNumber: string
  date: string
  customerName: string | null
  customerPhone: string | null
  items: InvoiceLine[]
  subtotal: number
  discount: number
  tax: number
  total: number
  paymentMethod: string
  paymentStatus: string
  amountReceived: number
  change: number
  design?: InvoiceDesign
}

const formatMoney = (value: number) =>
  `INR ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function colorFromHex(hex: string): [number, number, number] {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : DEFAULT_INVOICE_DESIGN.primaryColor.slice(1)
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ]
}

function buildInvoicePdf(data: InvoicePdfData) {
  const design = parseInvoiceDesign(data.design)
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const left = 18
  const right = pageWidth - 18
  const primary = colorFromHex(design.primaryColor)
  const accent = colorFromHex(design.accentColor)
  const hasBanner = design.layout === 'banner'

  if (hasBanner) {
    pdf.setFillColor(...primary)
    pdf.rect(0, 0, pageWidth, 43, 'F')
  } else if (design.layout === 'classic') {
    pdf.setFillColor(...primary)
    pdf.rect(0, 0, pageWidth, 3, 'F')
  }
  const headingColor: [number, number, number] = hasBanner ? [255, 255, 255] : [51, 59, 52]
  pdf.setTextColor(...headingColor)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(19)
  pdf.text(data.business.name || 'Your business', left, 19, { maxWidth: 112 })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  const shopLines = [
    data.business.address,
    data.business.phone,
    design.showGst && data.business.gstin ? `GSTIN: ${data.business.gstin}` : null,
  ]
    .filter((line): line is string => Boolean(line))
  if (shopLines.length) pdf.text(shopLines, left, 26, { maxWidth: 110 })

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.setTextColor(...(hasBanner ? [255, 255, 255] as [number, number, number] : primary))
  pdf.text(design.title || (design.showGst && data.business.gstin ? 'TAX INVOICE' : 'INVOICE'), right, 17, { align: 'right' })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.text(data.invoiceNumber, right, 25, { align: 'right' })
  pdf.text(new Date(data.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), right, 32, { align: 'right' })

  if (design.layout !== 'minimal') {
    pdf.setDrawColor(...primary)
    pdf.line(left, 43, right, 43)
  }
  let y = 55
  if (design.showCustomer) {
    pdf.setTextColor(83, 91, 84)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(9)
    pdf.text('BILLED TO', left, y)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(10)
    pdf.text(data.customerName || 'Walk-in customer', left, y + 7)
    if (data.customerPhone) pdf.text(data.customerPhone, left, y + 13)
  }

  const tableTop = design.showCustomer ? y + 25 : 55
  const columns = { item: left, qty: 119, rate: 139, tax: 161, amount: right }
  pdf.setFillColor(...accent)
  pdf.roundedRect(left, tableTop, right - left, 10, 1.5, 1.5, 'F')
  pdf.setTextColor(94, 103, 95)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(8)
  pdf.text('ITEM', columns.item + 3, tableTop + 6.5)
  pdf.text('QTY', columns.qty, tableTop + 6.5, { align: 'right' })
  pdf.text('RATE', columns.rate, tableTop + 6.5, { align: 'right' })
  pdf.text('TAX', columns.tax, tableTop + 6.5, { align: 'right' })
  pdf.text('AMOUNT', columns.amount - 3, tableTop + 6.5, { align: 'right' })

  y = tableTop + 16
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  data.items.forEach((item) => {
    const label = [
      item.product_name,
      item.variant_name,
      item.sku ? `SKU ${item.sku}` : null,
      item.discount_amount > 0 ? `Discount ${formatMoney(item.discount_amount)}` : null,
    ]
      .filter((value): value is string => Boolean(value))
      .join(' · ')
    const itemLines = pdf.splitTextToSize(label, 86) as string[]
    const rowHeight = Math.max(12, itemLines.length * 4.2 + 5)
    if (y + rowHeight > pageHeight - 55) {
      pdf.addPage()
      y = 22
    }
    pdf.setTextColor(51, 59, 52)
    pdf.text(itemLines, columns.item + 3, y)
    pdf.setTextColor(78, 87, 79)
    pdf.text(String(item.quantity), columns.qty, y, { align: 'right' })
    pdf.text(Number(item.unit_price).toFixed(2), columns.rate, y, { align: 'right' })
    pdf.text(`${Number(item.tax_rate).toFixed(1)}%`, columns.tax, y, { align: 'right' })
    pdf.setFont('helvetica', 'bold')
    pdf.text(Number(item.line_total).toFixed(2), columns.amount - 3, y, { align: 'right' })
    pdf.setFont('helvetica', 'normal')
    y += rowHeight
    pdf.setDrawColor(232, 236, 232)
    pdf.line(left, y - 2, right, y - 2)
  })

  let summaryTop: number
  if (y > pageHeight - 78) {
    pdf.addPage()
    summaryTop = 22
  } else {
    summaryTop = Math.max(y + 7, tableTop + 27)
  }
  const summaryLabelX = 129
  const summaryValueX = right - 3
  const summaryRows: Array<[string, number]> = [
    ['Subtotal', data.subtotal],
    ...(data.discount > 0 ? [['Discount', -data.discount] as [string, number]] : []),
    ['Tax', data.tax],
  ]
  let summaryY = summaryTop
  pdf.setFontSize(9)
  summaryRows.forEach(([label, amount]) => {
    pdf.setTextColor(label === 'Discount' ? 45 : 109, label === 'Discount' ? 123 : 117, label === 'Discount' ? 78 : 110)
    pdf.text(label, summaryLabelX, summaryY)
    pdf.text(`${amount < 0 ? '- ' : ''}${formatMoney(Math.abs(amount))}`, summaryValueX, summaryY, { align: 'right' })
    summaryY += 7
  })

  if (design.layout !== 'minimal') {
    pdf.setFillColor(...primary)
    pdf.roundedRect(summaryLabelX - 3, summaryY, right - summaryLabelX + 3, 15, 2, 2, 'F')
    pdf.setTextColor(255, 255, 255)
  } else {
    pdf.setDrawColor(...primary)
    pdf.roundedRect(summaryLabelX - 3, summaryY, right - summaryLabelX + 3, 15, 2, 2, 'S')
    pdf.setTextColor(...primary)
  }
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.text('TOTAL', summaryLabelX + 3, summaryY + 9.5)
  pdf.text(formatMoney(data.total), summaryValueX - 2, summaryY + 9.5, { align: 'right' })

  let paymentY = summaryY + 25
  if (data.paymentMethod === 'cash' || data.paymentStatus === 'succeeded') {
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9)
    pdf.setTextColor(104, 112, 105)
    pdf.text(`Payment: ${data.paymentMethod.replace('_', ' ').toUpperCase()}  ·  ${data.paymentStatus.toUpperCase()}`, left, paymentY)
    paymentY += 7
    pdf.text(`Amount received: ${formatMoney(data.amountReceived)}`, left, paymentY)
    if (data.change > 0) {
      paymentY += 7
      pdf.text(`Change returned: ${formatMoney(data.change)}`, left, paymentY)
    }
  } else {
    pdf.setTextColor(150, 103, 43)
    pdf.text(`Payment status: ${data.paymentStatus.toUpperCase()} — payment has not been recorded`, left, paymentY)
  }

  const termsLines = design.terms ? pdf.splitTextToSize(design.terms, right - left) as string[] : []
  const requestedFooterY = Math.max(paymentY + 18, summaryY + 36)
  let footerY = requestedFooterY
  if (requestedFooterY + termsLines.length * 3.2 + 22 > pageHeight) {
    pdf.addPage()
    footerY = 22
  }
  pdf.setDrawColor(228, 233, 228)
  pdf.line(left, footerY - 7, right, footerY - 7)
  pdf.setTextColor(111, 119, 112)
  pdf.setFont('helvetica', 'italic')
  pdf.setFontSize(9)
  pdf.text(design.thankYou || 'Thank you for your business.', pageWidth / 2, footerY, { align: 'center' })
  if (termsLines.length > 0) {
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(7)
    pdf.setTextColor(111, 119, 112)
    pdf.text(termsLines, left, footerY + 6, { maxWidth: right - left })
  }
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(7)
  pdf.text('Generated with NammaDukaan', pageWidth / 2, pageHeight - 9, { align: 'center' })
  return pdf
}

export function createInvoicePdfBlob(data: InvoicePdfData) {
  return buildInvoicePdf(data).output('blob')
}

export function downloadInvoicePdf(data: InvoicePdfData, printWindow?: Window | null) {
  const pdf = buildInvoicePdf(data)
  if (printWindow) {
    pdf.autoPrint()
    printWindow.location.href = pdf.output('bloburl').toString()
  } else {
    pdf.save(`${data.invoiceNumber}.pdf`)
  }
}
