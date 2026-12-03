import { useMemo, useState } from 'react'
import { InvoicePdfView } from '@/components/printing/InvoicePdfView'
import { ProductionLabelPrint } from '@/components/printing/ProductionLabelPrint'
import { ThermalReceiptPrint } from '@/components/printing/ThermalReceiptPrint'
import {
  FULFILLMENT_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PRICING_UNIT_LABEL,
} from '@/components/orders/labels'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { OrderDetailDTO } from '@/services/orders/get'
import type { ProductionLabelData, ReceiptPrintData } from '@/lib/printing/types'
import { useOutletDetail } from '@/hooks/api/useOutlets'

export type OrderPrintActionsProps = {
  order: OrderDetailDTO
  organizationId: string | null
}

type PrintMode = 'thermal' | 'invoice' | 'label'

function toReceiptData(
  order: OrderDetailDTO,
  outlet?: { name: string; address: string | null; phone: string | null } | null,
): ReceiptPrintData {
  return {
    outletName: outlet?.name ?? 'Babehwash Laundry',
    outletAddress: outlet?.address ?? null,
    outletPhone: outlet?.phone ?? null,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerWhatsapp: order.customerWhatsapp,
    createdAt: order.createdAt,
    lines: order.lines.map((line) => ({
      serviceName: line.serviceName,
      quantity: line.quantity,
      pricingUnit: PRICING_UNIT_LABEL[line.pricingUnit],
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    tax: order.tax,
    serviceFee: order.serviceFee,
    total: order.total,
    paidAmount: order.paidAmount,
    qrCodePayload: order.qrCodePayload,
    notes: order.notes,
    paymentStatusLabel: PAYMENT_STATUS_LABEL[order.paymentStatus],
    fulfillmentLabel: FULFILLMENT_LABEL[order.fulfillmentType],
  }
}

function toLabelData(
  order: OrderDetailDTO,
  outletName: string,
  serviceName: string,
): ProductionLabelData {
  return {
    outletName,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    serviceName,
    qrCodePayload: order.qrCodePayload,
  }
}

/** Opens reprint dialogs for thermal nota, PDF invoice, and production labels. */
export function OrderPrintActions({ order, organizationId }: OrderPrintActionsProps) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<PrintMode>('thermal')
  const outletQuery = useOutletDetail({
    organizationId,
    outletId: order.outletId,
    enabled: open,
  })

  const receiptData = useMemo(
    () => toReceiptData(order, outletQuery.data ?? null),
    [order, outletQuery.data],
  )

  const labelList = useMemo(() => {
    const outletName = outletQuery.data?.name ?? 'Babehwash Laundry'
    if (order.lines.length === 0) {
      return [toLabelData(order, outletName, ORDER_STATUS_LABEL[order.status])]
    }
    return order.lines.map((line) => toLabelData(order, outletName, line.serviceName))
  }, [order, outletQuery.data?.name])

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        Cetak ulang
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Cetak ulang"
        description={`Pilih format cetak untuk ${order.orderNumber}.`}
        className="max-w-3xl"
      >
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel="Mode cetak"
            variant="tabs"
            fullWidthOnMobile
            value={mode}
            onValueChange={setMode}
            options={[
              { value: 'thermal', label: 'Thermal' },
              { value: 'invoice', label: 'Invoice PDF' },
              { value: 'label', label: 'Label' },
            ]}
          />
          {mode === 'thermal' ? <ThermalReceiptPrint data={receiptData} /> : null}
          {mode === 'invoice' ? <InvoicePdfView data={receiptData} /> : null}
          {mode === 'label' ? (
            <div className="space-y-4">
              {labelList.map((label) => (
                <ProductionLabelPrint
                  key={`${label.orderNumber}-${label.serviceName}`}
                  data={label}
                />
              ))}
            </div>
          ) : null}
        </div>
      </Dialog>
    </>
  )
}
