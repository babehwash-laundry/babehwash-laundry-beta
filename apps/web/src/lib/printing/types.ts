/** Thermal paper width in millimeters. */
export type ThermalPaperWidth = 58 | 80

export type ReceiptLineInput = {
  serviceName: string
  quantity: number
  pricingUnit?: string | null
  unitPrice?: number | null
  lineTotal: number
}

/** Shared receipt payload for ESC/POS, CSS thermal print, and PDF invoice. */
export type ReceiptPrintData = {
  outletName: string
  outletAddress?: string | null
  outletPhone?: string | null
  orderNumber: string
  customerName: string
  customerWhatsapp?: string | null
  createdAt?: string | null
  lines: ReceiptLineInput[]
  subtotal: number
  discount: number
  tax?: number
  serviceFee?: number
  total: number
  paidAmount: number
  qrCodePayload?: string | null
  notes?: string | null
  paymentStatusLabel?: string | null
  fulfillmentLabel?: string | null
}

export type ProductionLabelData = {
  outletName: string
  orderNumber: string
  customerName: string
  serviceName: string
  estimatedReadyAt?: string | null
  qrCodePayload: string
}

export type BluetoothPrinterSupport = {
  supported: boolean
  /** Indonesian reason when unsupported; useful for UI copy. */
  reason: string | null
}
