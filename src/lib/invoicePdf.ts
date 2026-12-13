import { jsPDF } from 'jspdf'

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
  business: { name?: string; address?: string | null; phone?: string | null; gstin?: string | null }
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
}

const formatMoney = (value: number) =>
  `INR ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function downloadInvoicePdf(data: InvoicePdfData, printWindow?: Window | null) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const left = 18
  const right = pageWidth - 18
  const green: [number, number, number] = [32, 112, 75]

  pdf.setFillColor(...green)
  pdf.rect(0, 0, pageWidth, 43, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(19)
  pdf.text(data.business.name || 'Your business', left, 19, { maxWidth: 112 })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  const shopLines = [data.business.address, data.business.phone, data.business.gstin ? `GSTIN: ${data.business.gstin}` : null]
    .filter((line): line is string => Boolean(line))
  if (shopLines.length) pdf.text(shopLines, left, 26, { maxWidth: 110 })

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.text(data.business.gstin ? 'TAX INVOICE' : 'INVOICE', right, 17, { align: 'right' })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.text(data.invoiceNumber, right, 25, { align: 'right' })
  pdf.text(new Date(data.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), right, 32, { align: 'right' })

  let y = 55
  pdf.setTextColor(83, 91, 84)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(9)
  pdf.text('BILLED TO', left, y)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.text(data.customerName || 'Walk-in customer', left, y + 7)
  if (data.customerPhone) pdf.text(data.customerPhone, left, y + 13)

  const tableTop = y + 25
  const columns = { item: left, qty: 119, rate: 139, tax: 161, amount: right }
  pdf.setFillColor(242, 246, 242)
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

  pdf.setFillColor(...green)
  pdf.roundedRect(summaryLabelX - 3, summaryY, right - summaryLabelX + 3, 15, 2, 2, 'F')
  pdf.setTextColor(255, 255, 255)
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
    pdf.text(`Payment status: ${data.paymentStatus.toUpperCase()} — verify with your provider`, left, paymentY)
  }

  const footerY = Math.min(pageHeight - 20, Math.max(paymentY + 18, summaryY + 36))
  pdf.setDrawColor(228, 233, 228)
  pdf.line(left, footerY - 7, right, footerY - 7)
  pdf.setTextColor(111, 119, 112)
  pdf.setFont('helvetica', 'italic')
  pdf.setFontSize(9)
  pdf.text('Thank you for your business.', pageWidth / 2, footerY, { align: 'center' })
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(7)
  pdf.text('Generated with Ledgerly', pageWidth / 2, pageHeight - 9, { align: 'center' })
  if (printWindow) {
    pdf.autoPrint()
    printWindow.location.href = pdf.output('bloburl').toString()
  } else {
    pdf.save(`${data.invoiceNumber}.pdf`)
  }
}
