import { ReceiptTextIcon, WalletIcon } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Badge, StatusBadge } from './badge'
import { Button } from './button'
import { KpiCard } from './card'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from './carousel'
import { Combobox, type ComboboxOption } from './combobox'
import { DatePicker } from './date-picker'
import { DateRangePicker } from './date-range-picker'
import { BlockedDeleteDialog, ConfirmDeleteDialog, Dialog } from './dialog'
import {
  Drawer,
  DrawerBackdrop,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerIndent,
  DrawerIndentBackground,
  DrawerOverlay,
  DrawerPortal,
  DrawerProvider,
  DrawerSwipeArea,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerTrigger,
  DrawerViewport,
  FormDrawer,
  FormDrawerFooter,
  NestedFormDrawer,
} from './drawer'
import { FormField } from './field'
import { Input } from './input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from './input-group'
import { AnimatedNumber, Money } from './money'
import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE_OPTIONS,
  getPaginationRange,
  paginateItems,
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  TablePaginationFooter,
} from './pagination'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from './popover'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  type SelectOption,
} from './select'
import { SidebarMenuButton, SidebarProvider } from './sidebar'
import { Skeleton } from './skeleton'
import { EmptyState, ErrorState, StatusNotice, TableSkeleton } from './states'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from './table'
import { Textarea } from './textarea'
import { Tooltip, TruncatedText } from './tooltip'

describe('UI Design System components', () => {
  it('renders Button with tactile bevel radius, variant styles, and loading state preserving its label', () => {
    const html = renderToStaticMarkup(
      <Button variant="destructive" loading>
        Menyimpan
      </Button>,
    )

    expect(html).toContain('Menyimpan')
    expect(html).toContain('rounded-tactile')
    expect(html).toContain('disabled=""')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('animate-spin')
    expect(html).toContain('text-destructive-foreground')
  })

  it('renders FormField with required indicator, helper text, and accessible error message', () => {
    const html = renderToStaticMarkup(
      <FormField
        label="Nominal"
        htmlFor="nominal"
        required
        helperText="Masukkan angka bulat tanpa Rp."
        error="Nominal wajib diisi"
      >
        <Input defaultValue="" />
      </FormField>,
    )

    expect(html).toContain('for="nominal"')
    expect(html).toContain('*')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="nominal-helper nominal-error"')
    expect(html).toContain('Masukkan angka bulat tanpa Rp.')
    expect(html).toContain('Nominal wajib diisi')
    expect(html).toContain('text-destructive')
  })

  it('keeps a wrapped field id on the input so the label points at exactly one control', () => {
    const html = renderToStaticMarkup(
      <FormField
        label="Jumlah diterima"
        htmlFor="settle-jumlah"
        required
        error="Jumlah wajib diisi"
      >
        <div className="flex gap-2">
          <Input id="settle-jumlah" defaultValue="" />
          <button type="button">Isi lunas penuh</button>
        </div>
      </FormField>,
    )

    const inputIds = html.match(/id="settle-jumlah"/g) ?? []
    expect(inputIds).toHaveLength(1)
    expect(html).toContain('for="settle-jumlah"')
    expect(html).toContain('<input')
    expect(html).not.toMatch(/<div[^>]*id="settle-jumlah"/)
    expect(html.match(/id="settle-jumlah-error"/g)).toHaveLength(1)
  })

  it('renders Textarea with placeholder and aria-invalid', () => {
    const textareaHtml = renderToStaticMarkup(<Textarea aria-invalid placeholder="Catatan" />)

    expect(textareaHtml).toContain('placeholder="Catatan"')
    expect(textareaHtml).toContain('aria-invalid="true"')
  })

  it('renders Money with tabular-nums, Rupiah formatting, and semantic color tones', () => {
    const incomeHtml = renderToStaticMarkup(<Money amount={1250000} tone="income" />)
    const expenseHtml = renderToStaticMarkup(<Money amount={-250000} tone="expense" align="left" />)
    const zeroHtml = renderToStaticMarkup(<Money amount={0} tone="income" />)

    expect(incomeHtml).toContain('Rp 1.250.000')
    expect(incomeHtml).toContain('tabular-nums')
    expect(incomeHtml).toContain('text-income')
    expect(incomeHtml).toContain('text-right')

    expect(expenseHtml).toContain('-Rp 250.000')
    expect(expenseHtml).toContain('text-destructive')
    expect(expenseHtml).toContain('text-left')

    expect(zeroHtml).toContain('Rp 0')
    expect(zeroHtml).toContain('text-muted-foreground')

    const animatedMoneyHtml = renderToStaticMarkup(
      <Money amount={1250000} tone="income" animated />,
    )
    expect(animatedMoneyHtml).toContain('Rp 1.250.000')
    expect(animatedMoneyHtml).toContain('tabular-nums')
    expect(animatedMoneyHtml).toContain('text-income')

    const animatedCountHtml = renderToStaticMarkup(<AnimatedNumber value={42} />)
    const animatedPercentHtml = renderToStaticMarkup(
      <AnimatedNumber value={18.5} format={(v) => `${v.toFixed(1)}%`} />,
    )
    expect(animatedCountHtml).toContain('42')
    expect(animatedCountHtml).toContain('tabular-nums')
    expect(animatedPercentHtml).toContain('18.5%')
  })

  it('renders Badge and StatusBadge with English status keys and Indonesian labels', () => {
    const paid = renderToStaticMarkup(<StatusBadge status="paid" />)
    const overdue = renderToStaticMarkup(<StatusBadge status="overdue" />)
    const invited = renderToStaticMarkup(<StatusBadge status="invited" />)
    const unpaid = renderToStaticMarkup(<StatusBadge status="unpaid" />)
    const custom = renderToStaticMarkup(<Badge variant="capital">Setoran</Badge>)

    expect(paid).toContain('Lunas')
    expect(paid).toContain('bg-income-soft')
    expect(paid).toContain('<svg')

    expect(overdue).toContain('Jatuh tempo')
    expect(overdue).toContain('bg-warning-soft')
    expect(overdue).toContain('<svg')

    expect(invited).toContain('Undangan terkirim')
    expect(invited).toContain('bg-warning-soft')

    expect(unpaid).toContain('Belum')
    expect(unpaid).toContain('bg-muted')

    expect(custom).toContain('Setoran')
    expect(custom).toContain('bg-capital-soft')
  })

  it('renders KpiCard with default and hero tones alongside Table', () => {
    const kpiHtml = renderToStaticMarkup(
      <KpiCard
        label="Total Kas"
        value="Rp 12.500.000"
        hint="Realized naik dibanding bulan lalu"
        icon={WalletIcon}
      />,
    )
    const heroKpiHtml = renderToStaticMarkup(
      <KpiCard
        tone="hero"
        label="Saldo Total"
        value="Rp 24.000.000"
        hint="Akumulasi seluruh akun kas"
        icon={WalletIcon}
      />,
    )
    const tableHtml = renderToStaticMarkup(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Keterangan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>ATK</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    )

    expect(kpiHtml).toContain('Total Kas')
    expect(kpiHtml).toContain('Rp 12.500.000')
    expect(kpiHtml).toContain('tabular-nums')
    expect(kpiHtml).toContain('Realized naik dibanding bulan lalu')

    expect(heroKpiHtml).toContain('bg-primary')
    expect(heroKpiHtml).toContain('text-white')
    expect(heroKpiHtml).toContain('Saldo Total')
    expect(heroKpiHtml).toContain('Rp 24.000.000')

    expect(tableHtml).toContain('<table')
    expect(tableHtml).toContain('Keterangan')
    expect(tableHtml).toContain('ATK')
  })

  it('renders TableSkeleton, EmptyState, ErrorState, StatusNotice, Dialog, and ConfirmDeleteDialog', () => {
    const skeletonHtml = renderToStaticMarkup(<TableSkeleton />)
    const emptyHtml = renderToStaticMarkup(
      <EmptyState
        icon={ReceiptTextIcon}
        title="Belum ada transaksi"
        description="Catat pemasukan atau pengeluaran pertama Anda."
        action={<Button>Catat transaksi</Button>}
      />,
    )
    const errorHtml = renderToStaticMarkup(<ErrorState onRetry={() => {}} />)
    const noticeHtml = renderToStaticMarkup(
      <StatusNotice
        tone="ok"
        text="Transaksi berhasil disimpan."
        detail="Saldo kas diperbarui otomatis."
        onDismiss={() => {}}
      />,
    )
    const dialogHtml = renderToStaticMarkup(
      <Dialog
        open
        role="alertdialog"
        onOpenChange={() => {}}
        title="Sesi hampir berakhir"
        description="Simpan pekerjaan Anda sebelum keluar otomatis."
        footer={<Button>Tetap masuk</Button>}
      >
        <p>Sesi akan berakhir dalam 5 menit.</p>
      </Dialog>,
    )
    const confirmHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        title="Hapus transaksi?"
        itemName="ATK dan konsumsi rapat mingguan"
        amountMinor={-1250000}
        impactText="akan hilang dari kas dan dari laba realized."
        onConfirm={() => {}}
      />,
    )

    expect((skeletonHtml.match(/data-slot="table-skeleton-row"/g) ?? []).length).toBe(5)
    expect(skeletonHtml).toContain('data-slot="skeleton"')
    expect(skeletonHtml).toContain('animate-pulse')
    expect(emptyHtml).toContain('Belum ada transaksi')
    expect(emptyHtml).toContain('Catat transaksi')

    expect(errorHtml).toContain('Data tidak bisa dimuat')
    expect(errorHtml).toContain('Coba lagi')

    expect(noticeHtml).toContain('role="status"')
    expect(noticeHtml).toContain('bg-income-soft')
    expect(noticeHtml).toContain('Transaksi berhasil disimpan.')
    expect(noticeHtml).toContain('Saldo kas diperbarui otomatis.')
    expect(noticeHtml).toContain('Tutup')

    expect(dialogHtml).toContain('role="alertdialog"')
    expect(dialogHtml).toContain('Sesi hampir berakhir')
    expect(dialogHtml).toContain('Simpan pekerjaan Anda sebelum keluar otomatis.')
    expect(dialogHtml).toContain('Sesi akan berakhir dalam 5 menit.')
    expect(dialogHtml).toContain('Tetap masuk')
    expect(dialogHtml).not.toContain('aria-label="Tutup dialog"')

    expect(confirmHtml).toContain('role="alertdialog"')
    expect(confirmHtml).toContain('Ringkasan penghapusan')
    expect(confirmHtml).toContain('Hapus transaksi?')
    expect(confirmHtml).toContain('ATK dan konsumsi rapat mingguan')
    expect(confirmHtml).toContain('-Rp 1.250.000')
    expect(confirmHtml).toContain('Item di atas akan hilang dari kas dan dari laba realized.')
    expect(confirmHtml).toContain('Batal')
    expect(confirmHtml).toContain('Hapus')
    expect(confirmHtml).toContain('bg-black/50')
    expect(confirmHtml).toContain('dark:bg-black/70')
    expect(confirmHtml).not.toContain('bg-foreground/50')
  })

  it('renders Dialog tone, icon, ring, and layout variants', () => {
    const centeredHtml = renderToStaticMarkup(
      <Dialog
        open
        role="alertdialog"
        onOpenChange={() => {}}
        title="Keluar dari sesi?"
        description="Perubahan yang belum disimpan akan hilang."
        tone="warning"
        icon={<WalletIcon />}
        layout="centered"
        footer={<Button>Lanjut</Button>}
      />,
    )
    const ringlessHtml = renderToStaticMarkup(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Info akun"
        tone="info"
        icon={<WalletIcon />}
        showIconRing={false}
      >
        <p>Isi dialog</p>
      </Dialog>,
    )
    const plainHtml = renderToStaticMarkup(
      <Dialog open onOpenChange={() => {}} title="Tanpa ikon">
        <p>Isi dialog</p>
      </Dialog>,
    )
    const footerDialogHtml = renderToStaticMarkup(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Ringkasan"
        tone="info"
        icon={<WalletIcon />}
        footer={<Button variant="outline">Tutup</Button>}
      >
        <p>Isi ringkasan</p>
      </Dialog>,
    )

    expect(centeredHtml).toContain('data-slot="dialog-icon"')
    expect(centeredHtml).toContain('data-tone="warning"')
    expect(centeredHtml).toContain('data-slot="dialog-icon-ring"')
    expect(centeredHtml).toContain('data-slot="dialog-signal-pattern"')
    expect(centeredHtml).toContain('data-slot="dialog-signal-bubbles"')
    expect(centeredHtml).toContain('data-layout="centered"')
    expect(centeredHtml).toContain('text-center')
    expect(centeredHtml).not.toContain('aria-label="Tutup dialog"')

    expect(ringlessHtml).toContain('data-tone="info"')
    expect(ringlessHtml).not.toContain('data-slot="dialog-icon-ring"')
    expect(ringlessHtml).not.toContain('data-slot="dialog-signal-pattern"')
    expect(ringlessHtml).not.toContain('data-slot="dialog-signal-bubbles"')
    expect(ringlessHtml).toContain('data-layout="default"')
    expect(ringlessHtml).toContain('aria-label="Tutup dialog"')

    expect(footerDialogHtml).toContain('data-layout="default"')
    expect(footerDialogHtml).toContain('data-slot="dialog-icon-ring"')
    expect(footerDialogHtml).toContain('data-slot="dialog-signal-pattern"')
    expect(footerDialogHtml).toContain('data-slot="dialog-signal-bubbles"')
    expect(footerDialogHtml).not.toContain('aria-label="Tutup dialog"')
    expect(footerDialogHtml).toContain('Tutup')

    expect(plainHtml).not.toContain('data-slot="dialog-icon"')
    expect(plainHtml).toContain('data-slot="dialog-body"')
    expect(plainHtml).toContain('Isi dialog')
  })

  it('renders ConfirmDeleteDialog anatomy, friction controls, and loading state', () => {
    const anatomyHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        title="Hapus kategori?"
        itemName="Operasional"
        onConfirm={() => {}}
      />,
    )
    const textHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        title="Hapus organisasi?"
        itemName="Toko Maju"
        confirmText="Toko Maju"
        onConfirm={() => {}}
      />,
    )
    const customTextHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        title="Hapus organisasi?"
        itemName="Toko Maju"
        confirmText="HAPUS"
        confirmTextLabel="Ketik HAPUS untuk konfirmasi"
        confirmTextPlaceholder="HAPUS"
        onConfirm={() => {}}
      />,
    )
    const checkboxHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        onOpenChange={() => {}}
        title="Hapus organisasi?"
        itemName="Toko Maju"
        confirmCheckboxLabel="Saya paham data tidak bisa dipulihkan."
        onConfirm={() => {}}
      />,
    )
    const loadingHtml = renderToStaticMarkup(
      <ConfirmDeleteDialog
        open
        loading
        onOpenChange={() => {}}
        title="Hapus kategori?"
        itemName="Operasional"
        onConfirm={() => {}}
      />,
    )

    expect(anatomyHtml).toContain('data-tone="destructive"')
    expect(anatomyHtml).toContain('data-slot="dialog-icon-ring"')
    expect(anatomyHtml).toContain('data-slot="dialog-signal-pattern"')
    expect(anatomyHtml).toContain('Ringkasan penghapusan')
    expect(anatomyHtml).toContain('flex flex-col gap-1')
    expect(anatomyHtml).not.toContain('flex items-center justify-between gap-3')
    expect(anatomyHtml).toContain('Operasional')
    expect(anatomyHtml).toContain('Item di atas akan dihapus permanen.')
    expect(anatomyHtml).not.toContain('Rp')
    expect(anatomyHtml).not.toContain('<input')
    expect(anatomyHtml).not.toContain('role="checkbox"')
    expect(anatomyHtml).toContain('flex-col-reverse')
    expect(anatomyHtml).toContain('Hapus kategori')

    expect(textHtml).toContain('<input')
    expect(textHtml).toContain('placeholder="Toko Maju"')
    expect(textHtml).toContain('untuk melanjutkan')
    expect(textHtml).toMatch(/<button[^>]*disabled=""[^>]*>Hapus organisasi<\/button>/)

    expect(customTextHtml).toContain('Ketik HAPUS untuk konfirmasi')
    expect(customTextHtml).toContain('placeholder="HAPUS"')

    expect(checkboxHtml).toContain('role="checkbox"')
    expect(checkboxHtml).toContain('Saya paham data tidak bisa dipulihkan.')
    expect(checkboxHtml).toMatch(/<button[^>]*disabled=""[^>]*>Hapus organisasi<\/button>/)

    expect(loadingHtml).toContain('Menghapus...')
    expect(loadingHtml).toContain('aria-busy="true"')
  })

  it('renders BlockedDeleteDialog anatomy with safe dismiss and deactivate actions', () => {
    const html = renderToStaticMarkup(
      <BlockedDeleteDialog
        open
        onOpenChange={() => {}}
        title="Kategori tidak bisa dihapus"
        description="Kategori ini masih dipakai oleh 12 transaksi."
        onDeactivate={() => {}}
      />,
    )
    const loadingHtml = renderToStaticMarkup(
      <BlockedDeleteDialog
        open
        loading
        onOpenChange={() => {}}
        title="Kategori tidak bisa dihapus"
        description="Kategori ini masih dipakai oleh 12 transaksi."
        deactivateLabel="Arsipkan"
        onDeactivate={() => {}}
      />,
    )

    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('data-tone="warning"')
    expect(html).toContain('data-slot="dialog-icon-ring"')
    expect(html).toContain('Kategori tidak bisa dihapus')
    expect(html).toContain('Kategori ini masih dipakai oleh 12 transaksi.')
    expect(html).toContain('Tutup')
    expect(html).toContain('Nonaktifkan')
    expect(html).toContain('max-w-md')
    expect(html).not.toContain('aria-label="Tutup dialog"')
    expect(loadingHtml).toContain('Arsipkan')
    expect(loadingHtml).toContain('aria-busy="true"')
  })

  it('renders Popover trigger and SSR-safe dialog content with Wise styling and render prop support', () => {
    const closedHtml = renderToStaticMarkup(
      <Popover>
        <PopoverTrigger>Filter lanjutan</PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>Opsi filter</PopoverTitle>
            <PopoverDescription>Pilih rentang tanggal.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>,
    )

    expect(closedHtml).toContain('data-slot="popover-trigger"')
    expect(closedHtml).toContain('aria-haspopup="dialog"')
    expect(closedHtml).toContain('aria-expanded="false"')
    expect(closedHtml).toContain('cursor-pointer')
    expect(closedHtml).not.toContain('role="dialog"')

    const openHtml = renderToStaticMarkup(
      <Popover defaultOpen>
        <PopoverTrigger render={<Button variant="outline">Info saldo</Button>} />
        <PopoverContent side="top" align="end" sideOffset={8}>
          <PopoverHeader>
            <PopoverTitle>Detail saldo</PopoverTitle>
            <PopoverDescription>Saldo kas operasional saat ini.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>,
    )

    expect(openHtml).toContain('data-slot="popover-trigger"')
    expect(openHtml).toContain('aria-haspopup="dialog"')
    expect(openHtml).toContain('aria-expanded="true"')
    expect(openHtml).toContain('cursor-pointer')
    expect(openHtml).toContain('role="dialog"')
    expect(openHtml).toContain('data-side="top"')
    expect(openHtml).toContain('data-align="end"')
    expect(openHtml).toContain('rounded-tactile')
    expect(openHtml).toContain('bg-popover')
    expect(openHtml).toContain('Detail saldo')
    expect(openHtml).toContain('Saldo kas operasional saat ini.')
  })

  it('renders Combobox with 44px touch target, role="combobox", aria-invalid, cursor-pointer, and options', () => {
    const accountOptions: ComboboxOption[] = [
      { value: 'kas', label: 'Kas Kecil', keywords: ['tunai'] },
      { value: 'bca', label: 'Bank BCA' },
      { value: 'mandiri', label: 'Bank Mandiri (Nonaktif)', disabled: true },
    ]

    const closedHtml = renderToStaticMarkup(
      <FormField label="Akun kas" htmlFor="akun-kas" required error="Akun wajib dipilih">
        <Combobox
          name="accountId"
          options={accountOptions}
          value="kas"
          onValueChange={() => {}}
          placeholder="Pilih akun"
        />
      </FormField>,
    )

    expect(closedHtml).toContain('data-slot="combobox-trigger"')
    expect(closedHtml).toContain('role="combobox"')
    expect(closedHtml).toContain('aria-expanded="false"')
    expect(closedHtml).toContain('aria-invalid="true"')
    expect(closedHtml).toContain('aria-required="true"')
    expect(closedHtml).toContain('h-11')
    expect(closedHtml).toContain('cursor-pointer')
    expect(closedHtml).toContain('focus-visible:ring-2 focus-visible:ring-ring')
    expect(closedHtml).toContain('Kas Kecil')
    expect(closedHtml).toContain('type="hidden" name="accountId" value="kas"')

    const openHtml = renderToStaticMarkup(
      <Combobox
        options={accountOptions}
        value="kas"
        onValueChange={() => {}}
        defaultOpen
        searchPlaceholder="Cari akun..."
      />,
    )

    expect(openHtml).toContain('data-slot="combobox-content"')
    expect(openHtml).toContain('role="searchbox"')
    expect(openHtml).toContain('placeholder="Cari akun..."')
    expect(openHtml).toContain('role="listbox"')
    expect(openHtml).toContain('role="option"')
    expect(openHtml).toContain('min-h-10')
    expect(openHtml).toContain('aria-selected="true"')
    expect(openHtml).toContain('aria-disabled="true"')
    expect(openHtml).toContain('Bank BCA')
    expect(openHtml).toContain('<svg')

    const emptyHtml = renderToStaticMarkup(
      <Combobox
        options={[]}
        value=""
        onValueChange={() => {}}
        defaultOpen
        searchable={false}
        emptyMessage="Tidak ada akun."
      />,
    )

    expect(emptyHtml).toContain('Pilih opsi...')
    expect(emptyHtml).toContain('Tidak ada akun.')
    expect(emptyHtml).not.toContain('role="searchbox"')
  })

  it('renders Skeleton with base styling and custom className', () => {
    const html = renderToStaticMarkup(<Skeleton className="h-6 w-32" />)

    expect(html).toContain('data-slot="skeleton"')
    expect(html).toContain('animate-pulse')
    expect(html).toContain('rounded-xl')
    expect(html).toContain('bg-muted')
    expect(html).toContain('h-6 w-32')
  })

  it('renders DateRangePicker with 44px trigger, Indonesian range formatting, clear button, and 2-month calendar grid', () => {
    const emptyHtml = renderToStaticMarkup(
      <DateRangePicker value={{ from: '', to: '' }} onChange={() => {}} />,
    )
    expect(emptyHtml).toContain('data-slot="date-range-picker-trigger"')
    expect(emptyHtml).toContain('h-11')
    expect(emptyHtml).toContain('cursor-pointer')
    expect(emptyHtml).toContain('Pilih rentang tanggal')
    expect(emptyHtml).not.toContain('data-slot="date-range-picker-clear"')

    const singleDayHtml = renderToStaticMarkup(
      <DateRangePicker
        value={{ from: '2026-11-21', to: '2026-11-21' }}
        onChange={() => {}}
        allowClear
      />,
    )
    expect(singleDayHtml).toContain('21 Nov 2026')
    expect(singleDayHtml).toContain('data-slot="date-range-picker-clear"')

    const openRangeHtml = renderToStaticMarkup(
      <DateRangePicker
        value={{ from: '2026-11-01', to: '2026-11-05' }}
        onChange={() => {}}
        defaultOpen
      />,
    )
    expect(openRangeHtml).toContain('1 Nov 2026 - 5 Nov 2026')
    expect(openRangeHtml).not.toContain('—')
    expect(openRangeHtml).toContain('md:grid-cols-2')
    expect(openRangeHtml).toContain('November 2026')
    expect(openRangeHtml).toContain('Desember 2026')
    expect(openRangeHtml).toContain('Min')
    expect(openRangeHtml).toContain('Sab')
    expect(openRangeHtml).toContain('data-date="2026-11-01"')
    expect(openRangeHtml).toContain('bg-primary')
    expect(openRangeHtml).toContain('bg-secondary')
  })

  it('integrates PopoverTrigger render prop cleanly with SidebarMenuButton including collapsed tooltip mode', () => {
    const html = renderToStaticMarkup(
      <SidebarProvider defaultOpen={false}>
        <Popover>
          <PopoverTrigger
            render={
              <SidebarMenuButton tooltip="Sari Wulandari">
                <span>Sari</span>
              </SidebarMenuButton>
            }
          />
          <PopoverContent>
            <div>Menu akun</div>
          </PopoverContent>
        </Popover>
      </SidebarProvider>,
    )

    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain('data-sidebar="menu-button"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('aria-label="Sari Wulandari"')
    expect(html).toContain('justify-center')
    expect(html).toContain('cursor-pointer')
  })

  it('renders DatePicker with Input, trailing Calendar trigger, FormField props, and 1-month Indonesian calendar', () => {
    const closedHtml = renderToStaticMarkup(
      <FormField label="Tanggal" htmlFor="tx-date" required error="Tanggal wajib diisi">
        <DatePicker name="occurredOn" value="2026-11-21" onChange={() => {}} />
      </FormField>,
    )

    expect(closedHtml).toContain('id="tx-date"')
    expect(closedHtml).toContain('data-slot="date-picker-input"')
    expect(closedHtml).toContain('value="21 Nov 2026"')
    expect(closedHtml).toContain('aria-invalid="true"')
    expect(closedHtml).toContain('aria-required="true"')
    expect(closedHtml).toContain('h-11')
    expect(closedHtml).toContain('pr-11')
    expect(closedHtml).toContain('data-slot="date-picker-trigger"')
    expect(closedHtml).toContain('aria-haspopup="dialog"')
    expect(closedHtml).toContain('aria-label="Pilih tanggal"')
    expect(closedHtml).toContain('cursor-pointer')
    expect(closedHtml).toContain('type="hidden" name="occurredOn" value="2026-11-21"')

    const openHtml = renderToStaticMarkup(
      <DatePicker value="2026-11-21" onChange={() => {}} max="2026-11-21" defaultOpen />,
    )

    expect(openHtml).toContain('data-slot="date-picker-calendar"')
    expect(openHtml).toContain('November 2026')
    expect(openHtml).toContain('Min')
    expect(openHtml).toContain('Sab')
    expect(openHtml).toContain('data-date="2026-11-21"')
    expect(openHtml).toContain('aria-pressed="true"')
    expect(openHtml).toContain('bg-primary')
    expect(openHtml).toContain('data-date="2026-11-22"')
    expect(openHtml).toContain('disabled=""')
  })

  it('renders Tooltip with accessible role, text-sm contrast styling, and separates Popover/Combobox positioners from animated content', () => {
    const closedTooltipHtml = renderToStaticMarkup(
      <Tooltip content="Lihat detail">
        <Button size="icon" aria-label="Lihat detail">
          <span>I</span>
        </Button>
      </Tooltip>,
    )
    expect(closedTooltipHtml).toContain('aria-label="Lihat detail"')
    expect(closedTooltipHtml).not.toContain('role="tooltip"')

    const openTooltipHtml = renderToStaticMarkup(
      <Tooltip content="Hapus transaksi" defaultOpen side="bottom">
        <Button size="icon" aria-label="Hapus">
          <span>H</span>
        </Button>
      </Tooltip>,
    )
    expect(openTooltipHtml).toContain('role="tooltip"')
    expect(openTooltipHtml).toContain('data-slot="tooltip-positioner"')
    expect(openTooltipHtml).toContain('data-slot="tooltip-content"')
    expect(openTooltipHtml).toContain('data-side="bottom"')
    expect(openTooltipHtml).toContain('text-sm')
    expect(openTooltipHtml).toContain('Hapus transaksi')
    expect(openTooltipHtml).toContain('aria-describedby=')

    const truncatedHtml = renderToStaticMarkup(
      <TruncatedText text="Pembayaran langganan layanan cloud tahunan untuk divisi operasional" />,
    )
    expect(truncatedHtml).toContain('data-slot="truncated-text"')
    expect(truncatedHtml).toContain('line-clamp-2')
    expect(truncatedHtml).toContain(
      'Pembayaran langganan layanan cloud tahunan untuk divisi operasional',
    )

    const popoverHtml = renderToStaticMarkup(
      <Popover defaultOpen>
        <PopoverTrigger>Buka</PopoverTrigger>
        <PopoverContent>Isi</PopoverContent>
      </Popover>,
    )
    expect(popoverHtml).toContain('data-slot="popover-positioner"')
    expect(popoverHtml).toContain('data-slot="popover-content"')
    expect(popoverHtml).toContain('zoom-in-95')
    expect(popoverHtml).toContain('slide-in-from-top-2')

    const comboboxHtml = renderToStaticMarkup(
      <Combobox
        options={[{ value: 'a', label: 'Opsi A' }]}
        value="a"
        onValueChange={() => {}}
        defaultOpen
      />,
    )
    expect(comboboxHtml).toContain('data-slot="combobox-positioner"')
    expect(comboboxHtml).toContain('data-slot="combobox-content"')
    expect(comboboxHtml).toContain('zoom-in-95')
    expect(comboboxHtml).toContain('slide-in-from-top-2')
  })

  it('computes pagination defaults, paginateItems slices, and getPaginationRange slots accurately', () => {
    expect(DEFAULT_PAGE_SIZE).toBe(10)
    expect(DEFAULT_PAGE_SIZE_OPTIONS).toEqual([10, 20, 50, 100])

    expect(getPaginationRange(1, 0)).toEqual([])
    expect(getPaginationRange(1, 1)).toEqual([1])
    expect(getPaginationRange(3, 5)).toEqual([1, 2, 3, 4, 5])
    expect(getPaginationRange(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])

    // Near start for totalPages > 7
    expect(getPaginationRange(1, 22)).toEqual([1, 2, 3, 4, 'ellipsis', 22])
    expect(getPaginationRange(2, 22)).toEqual([1, 2, 3, 4, 'ellipsis', 22])
    expect(getPaginationRange(3, 22)).toEqual([1, 2, 3, 4, 'ellipsis', 22])
    expect(getPaginationRange(4, 22)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 22])

    // Middle for totalPages > 7
    expect(getPaginationRange(5, 22)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 22])
    expect(getPaginationRange(11, 22)).toEqual([1, 'ellipsis', 10, 11, 12, 'ellipsis', 22])
    expect(getPaginationRange(18, 22)).toEqual([1, 'ellipsis', 17, 18, 19, 'ellipsis', 22])

    // Near end for totalPages > 7
    expect(getPaginationRange(19, 22)).toEqual([1, 'ellipsis', 18, 19, 20, 21, 22])
    expect(getPaginationRange(20, 22)).toEqual([1, 'ellipsis', 19, 20, 21, 22])
    expect(getPaginationRange(21, 22)).toEqual([1, 'ellipsis', 19, 20, 21, 22])
    expect(getPaginationRange(22, 22)).toEqual([1, 'ellipsis', 19, 20, 21, 22])

    // Smallest > 7 boundary (8 pages) and out-of-bounds clamping
    expect(getPaginationRange(4, 8)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 8])
    expect(getPaginationRange(5, 8)).toEqual([1, 'ellipsis', 4, 5, 6, 7, 8])
    expect(getPaginationRange(0, 22)).toEqual([1, 2, 3, 4, 'ellipsis', 22])
    expect(getPaginationRange(99, 22)).toEqual([1, 'ellipsis', 19, 20, 21, 22])

    // paginateItems edge cases
    expect(paginateItems([], 2, 10)).toEqual({
      items: [],
      page: 1,
      pageSize: 10,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      total: 0,
    })

    const sample = Array.from({ length: 25 }, (_, i) => `item-${i + 1}`)
    expect(paginateItems(sample, 1, 10)).toEqual({
      items: sample.slice(0, 10),
      page: 1,
      pageSize: 10,
      totalPages: 3,
      startIndex: 1,
      endIndex: 10,
      total: 25,
    })
    expect(paginateItems(sample, 3, 10)).toEqual({
      items: sample.slice(20, 25),
      page: 3,
      pageSize: 10,
      totalPages: 3,
      startIndex: 21,
      endIndex: 25,
      total: 25,
    })
    expect(paginateItems(sample, 99, 10)).toEqual({
      items: sample.slice(20, 25),
      page: 3,
      pageSize: 10,
      totalPages: 3,
      startIndex: 21,
      endIndex: 25,
      total: 25,
    })
    expect(paginateItems(sample, 0, 0)).toEqual({
      items: sample.slice(0, 10),
      page: 1,
      pageSize: 10,
      totalPages: 3,
      startIndex: 1,
      endIndex: 10,
      total: 25,
    })
  })

  it('renders TableFooter, Pagination primitives, and TablePaginationFooter across empty, single-page, and multi-page states', () => {
    const tableWithFooterHtml = renderToStaticMarkup(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>Baris 1</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    )
    expect(tableWithFooterHtml).toContain('<tfoot')
    expect(tableWithFooterHtml).toContain('Total')

    const primitiveHtml = renderToStaticMarkup(
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#prev" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#1" isActive>
              1
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#next" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    )
    expect(primitiveHtml).toContain('data-slot="pagination"')
    expect(primitiveHtml).toContain('aria-current="page"')
    expect(primitiveHtml).toContain('Halaman lainnya')
    expect(primitiveHtml).toContain('Sebelumnya')
    expect(primitiveHtml).toContain('Berikutnya')

    const emptyFooterHtml = renderToStaticMarkup(
      <TablePaginationFooter
        page={1}
        pageSize={10}
        total={0}
        itemLabel="transaksi"
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )
    expect(emptyFooterHtml).toContain('data-slot="table-pagination-footer"')
    expect(emptyFooterHtml).toContain('Menampilkan 0 transaksi')
    expect(emptyFooterHtml).toContain('Baris per halaman')
    expect(emptyFooterHtml).toContain('aria-label="Baris per halaman"')
    expect((emptyFooterHtml.match(/disabled=""/g) ?? []).length).toBe(2)

    const singlePageFooterHtml = renderToStaticMarkup(
      <TablePaginationFooter
        page={1}
        pageSize={10}
        total={5}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )
    expect(singlePageFooterHtml).toContain('Menampilkan 1 hingga 5 dari 5 data')
    expect(singlePageFooterHtml).toContain('aria-current="page"')
    expect((singlePageFooterHtml.match(/disabled=""/g) ?? []).length).toBe(2)

    const multiPageMiddleHtml = renderToStaticMarkup(
      <TablePaginationFooter
        page={11}
        pageSize={10}
        total={215}
        ariaLabel="Paginasi transaksi"
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )
    expect(multiPageMiddleHtml).toContain('Menampilkan 101 hingga 110 dari 215 data')
    expect(multiPageMiddleHtml).toContain('aria-label="Paginasi transaksi"')
    expect(multiPageMiddleHtml).not.toContain('<select')
    expect(multiPageMiddleHtml).not.toContain('<option')
    expect(multiPageMiddleHtml).toContain('data-slot="select-trigger"')
    expect(multiPageMiddleHtml).toContain('data-size="sm"')
    expect(multiPageMiddleHtml).toContain('10 baris')
    expect(multiPageMiddleHtml).toMatch(/aria-current="page"[^>]*aria-label="Halaman 11"/)
    expect(multiPageMiddleHtml).toContain('Halaman lainnya')
    expect(multiPageMiddleHtml).not.toContain('disabled=""')

    const customPageSizeHtml = renderToStaticMarkup(
      <TablePaginationFooter
        page={1}
        pageSize={50}
        total={215}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )
    expect(customPageSizeHtml).toContain('50 baris')
    expect(customPageSizeHtml).toContain('Menampilkan 1 hingga 50 dari 215 data')

    const lastPageHtml = renderToStaticMarkup(
      <TablePaginationFooter
        page={22}
        pageSize={10}
        total={215}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    )
    expect(lastPageHtml).toContain('Menampilkan 211 hingga 215 dari 215 data')
    expect((lastPageHtml.match(/disabled=""/g) ?? []).length).toBe(1)
    expect(lastPageHtml).toMatch(/aria-current="page"[^>]*aria-label="Halaman 22"/)
  })

  it('renders Select with default and sm triggers, items/placeholder SSR resolution, FormField props, and popup parts', () => {
    const kindOptionList: SelectOption[] = [
      { value: 'income', label: 'Pemasukan' },
      { value: 'expense', label: 'Pengeluaran' },
      { value: 'transfer', label: 'Transfer Antar Kas', disabled: true },
    ]

    const placeholderHtml = renderToStaticMarkup(
      <FormField label="Tipe transaksi" htmlFor="tx-kind" required error="Tipe wajib dipilih">
        <Select items={kindOptionList} value={null} name="kind" onValueChange={() => {}}>
          <SelectTrigger>
            <SelectValue placeholder="Pilih tipe transaksi" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Jenis</SelectLabel>
              {kindOptionList.map((option) => (
                <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </FormField>,
    )

    expect(placeholderHtml).toContain('for="tx-kind"')
    expect(placeholderHtml).toContain('id="tx-kind"')
    expect(placeholderHtml).toContain('data-slot="select-trigger"')
    expect(placeholderHtml).toContain('data-size="default"')
    expect(placeholderHtml).toContain('role="combobox"')
    expect(placeholderHtml).toContain('aria-expanded="false"')
    expect(placeholderHtml).toContain('aria-haspopup="listbox"')
    expect(placeholderHtml).toContain('aria-invalid="true"')
    expect(placeholderHtml).toContain('aria-required="true"')
    expect(placeholderHtml).toContain('aria-describedby="tx-kind-error"')
    expect(placeholderHtml).toContain('h-11')
    expect(placeholderHtml).toContain('rounded-tactile')
    expect(placeholderHtml).toContain('cursor-pointer')
    expect(placeholderHtml).toContain('data-slot="select-value"')
    expect(placeholderHtml).toContain('data-placeholder=""')
    expect(placeholderHtml).toContain('Pilih tipe transaksi')
    expect(placeholderHtml).toContain('name="kind"')

    const selectedHtml = renderToStaticMarkup(
      <Select items={kindOptionList} value="expense" onValueChange={() => {}}>
        <SelectTrigger size="sm" aria-label="Filter tipe">
          <SelectValue placeholder="Semua tipe" />
        </SelectTrigger>
        <SelectContent>
          {kindOptionList.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    )

    expect(selectedHtml).toContain('data-size="sm"')
    expect(selectedHtml).toContain('h-9')
    expect(selectedHtml).toContain('rounded-tactile')
    expect(selectedHtml).toContain('aria-label="Filter tipe"')
    expect(selectedHtml).toContain('Pengeluaran')
    expect(selectedHtml).not.toContain('Semua tipe')
    expect(selectedHtml).not.toContain('data-placeholder=""')

    const disabledHtml = renderToStaticMarkup(
      <Select items={{ income: 'Pemasukan', expense: 'Pengeluaran' }} value="income" disabled>
        <SelectTrigger aria-label="Tipe terkunci">
          <SelectValue placeholder="Pilih tipe" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="income">Pemasukan</SelectItem>
        </SelectContent>
      </Select>,
    )

    expect(disabledHtml).toContain('disabled=""')
    expect(disabledHtml).toContain('data-disabled=""')
    expect(disabledHtml).toContain('Pemasukan')

    const openHtml = renderToStaticMarkup(
      <Select items={kindOptionList} value="income" defaultOpen onValueChange={() => {}}>
        <SelectTrigger aria-label="Tipe">
          <SelectValue placeholder="Pilih tipe" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Arus kas</SelectLabel>
            <SelectItem value="income">Pemasukan</SelectItem>
            <SelectItem value="expense">Pengeluaran</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectItem value="transfer" disabled>
            Transfer Antar Kas
          </SelectItem>
        </SelectContent>
      </Select>,
    )

    expect(openHtml).toContain('data-popup-open=""')
    expect(openHtml).toContain('aria-expanded="true"')
    expect(openHtml).toContain('Pemasukan')
    expect(typeof SelectContent).toBe('function')
    expect(typeof SelectGroup).toBe('function')
    expect(typeof SelectLabel).toBe('function')
    expect(typeof SelectSeparator).toBe('function')
    expect(typeof SelectItem).toBe('function')
  })

  it('renders Carousel primitives with accessible roles, slides, and navigation controls', () => {
    const html = renderToStaticMarkup(
      <Carousel aria-label="Contoh carousel">
        <CarouselContent>
          <CarouselItem>Slide Satu</CarouselItem>
          <CarouselItem>Slide Dua</CarouselItem>
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>,
    )

    expect(html).toContain('role="region"')
    expect(html).toContain('aria-roledescription="carousel"')
    expect(html).toContain('aria-label="Contoh carousel"')
    expect(html).toContain('data-slot="carousel"')
    expect(html).toContain('data-slot="carousel-content"')
    expect(html).toContain('aria-roledescription="slide"')
    expect(html).toContain('data-slot="carousel-item"')
    expect(html).toContain('Slide Satu')
    expect(html).toContain('Slide Dua')
    expect(html).toContain('data-slot="carousel-previous"')
    expect(html).toContain('Slide sebelumnya')
    expect(html).toContain('data-slot="carousel-next"')
    expect(html).toContain('Slide berikutnya')
  })

  it('renders InputGroup with currency addons, button action, and FormField a11y forwarding', () => {
    const html = renderToStaticMarkup(
      <FormField
        label="Nilai tagihan"
        htmlFor="bill-amount"
        required
        error="Nilai tagihan wajib diisi"
      >
        <InputGroup>
          <InputGroupInput
            inputMode="numeric"
            placeholder="Contoh: 8.000.000"
            className="tabular-nums"
            defaultValue="8.000.000"
          />
          <InputGroupAddon align="inline-start">
            <InputGroupText>Rp</InputGroupText>
          </InputGroupAddon>
          <InputGroupAddon align="inline-end">
            <InputGroupButton variant="secondary" size="sm">
              Lunas penuh
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </FormField>,
    )

    expect(html).toContain('data-slot="input-group"')
    expect(html).toContain('role="group"')
    expect(html).toContain('data-slot="input-group-control"')
    expect(html).toContain('id="bill-amount"')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="bill-amount-error"')
    expect(html).toContain('data-slot="input-group-addon"')
    expect(html).toContain('data-align="inline-start"')
    expect(html).toContain('data-align="inline-end"')
    expect(html).toContain('data-slot="input-group-text"')
    expect(html).toContain('>Rp<')
    expect(html).toContain('data-slot="input-group-button"')
    expect(html).toContain('Lunas penuh')
    expect(html).toContain('tabular-nums')
  })

  it('renders FormDrawer responsive SSR markup with swipe handle, desktop close button, scrollable body, and footer', () => {
    const closedHtml = renderToStaticMarkup(
      <FormDrawer open={false} onOpenChange={() => {}} title="Tertutup">
        <p>Tidak tampil</p>
      </FormDrawer>,
    )
    expect(closedHtml).toBe('')

    const responsiveHtml = renderToStaticMarkup(
      <FormDrawer
        open
        onOpenChange={() => {}}
        title="Tambah layanan"
        description="Atur nama, kategori, dan tarif dasar layanan laundry."
        footer={
          <FormDrawerFooter
            formId="service-form"
            submitLabel="Simpan layanan"
            onCancel={() => {}}
          />
        }
      >
        <form id="service-form">
          <Input placeholder="Cuci Komplit" />
        </form>
      </FormDrawer>,
    )

    expect(responsiveHtml).toContain('data-slot="drawer-overlay"')
    expect(responsiveHtml).toContain('data-slot="drawer-viewport"')
    expect(responsiveHtml).toContain('data-slot="drawer-content"')
    expect(responsiveHtml).toContain('data-side="responsive"')
    expect(responsiveHtml).toContain('role="dialog"')
    expect(responsiveHtml).toContain('aria-modal="true"')
    expect(responsiveHtml).toContain('aria-labelledby=')
    expect(responsiveHtml).toContain('aria-describedby=')
    expect(responsiveHtml).toContain('data-slot="drawer-swipe-handle"')
    expect(responsiveHtml).toContain('md:hidden')
    expect(responsiveHtml).toContain('h-1.5 w-9 rounded-full')
    expect(responsiveHtml).toContain('aria-label="Tutup panel"')
    expect(responsiveHtml).toContain('hidden md:inline-flex')
    expect(responsiveHtml).toContain('data-slot="drawer-header"')
    expect(responsiveHtml).toContain('data-slot="drawer-title"')
    expect(responsiveHtml).toContain('data-slot="drawer-description"')
    expect(responsiveHtml).toContain('data-slot="drawer-body"')
    expect(responsiveHtml).toContain('data-drawer-content=""')
    expect(responsiveHtml).toContain('data-slot="drawer-footer"')
    expect(responsiveHtml).toContain('env(safe-area-inset-bottom)')
    expect(responsiveHtml).toContain('md:max-w-lg')
    expect(responsiveHtml).toContain('Tambah layanan')
    expect(responsiveHtml).toContain('Atur nama, kategori, dan tarif dasar layanan laundry.')
    expect(responsiveHtml).toContain('data-nested-drawer-open')

    const rightHtml = renderToStaticMarkup(
      <FormDrawer open side="right" size="xl" onOpenChange={() => {}} title="Detail pesanan">
        <p>Ringkasan</p>
      </FormDrawer>,
    )
    expect(rightHtml).toContain('data-side="right"')
    expect(rightHtml).toContain('max-w-2xl')
    expect(rightHtml).not.toContain('data-slot="drawer-swipe-handle"')

    const bottomHtml = renderToStaticMarkup(
      <FormDrawer open side="bottom" onOpenChange={() => {}} title="Filter status">
        <p>Pilihan filter</p>
      </FormDrawer>,
    )
    expect(bottomHtml).toContain('data-side="bottom"')
    expect(bottomHtml).toContain('data-slot="drawer-swipe-handle"')
    expect(bottomHtml).toContain('rounded-t-2xl')
  })

  it('renders FormDrawerFooter with responsive stacking, touch targets, form association, and loading state', () => {
    const idleHtml = renderToStaticMarkup(
      <FormDrawerFooter
        formId="customer-form"
        submitLabel="Simpan pelanggan"
        onCancel={() => {}}
      />,
    )

    expect(idleHtml).toContain('data-slot="form-drawer-footer"')
    expect(idleHtml).toContain('flex-col-reverse')
    expect(idleHtml).toContain('sm:flex-row')
    expect(idleHtml).toContain('min-h-11')
    expect(idleHtml).toContain('form="customer-form"')
    expect(idleHtml).toContain('type="submit"')
    expect(idleHtml).toContain('Simpan pelanggan')
    expect(idleHtml).toContain('Batal')

    const loadingHtml = renderToStaticMarkup(
      <FormDrawerFooter
        formId="customer-form"
        submitLabel="Menyimpan..."
        cancelLabel="Tutup"
        loading
        onCancel={() => {}}
      />,
    )

    expect((loadingHtml.match(/disabled=""/g) ?? []).length).toBe(2)
    expect(loadingHtml).toContain('aria-busy="true"')
    expect(loadingHtml).toContain('animate-spin')
    expect(loadingHtml).toContain('Menyimpan...')
    expect(loadingHtml).toContain('Tutup')
  })

  it('supports nested FormDrawer composition and exports all Base UI Drawer primitives', () => {
    const nestedHtml = renderToStaticMarkup(
      <FormDrawer open onOpenChange={() => {}} title="Pesanan baru">
        <p>Form utama</p>
        <NestedFormDrawer open onOpenChange={() => {}} title="Tambah pelanggan cepat">
          <p>Form sekunder</p>
        </NestedFormDrawer>
      </FormDrawer>,
    )

    expect(nestedHtml).toContain('Pesanan baru')
    expect(nestedHtml).toContain('Tambah pelanggan cepat')
    expect(nestedHtml).toContain('data-nested=""')
    // Only the root drawer renders the backdrop overlay in nested stacks
    expect((nestedHtml.match(/data-slot="drawer-overlay"/g) ?? []).length).toBe(1)
    expect((nestedHtml.match(/role="dialog"/g) ?? []).length).toBe(2)

    const lowLevelHtml = renderToStaticMarkup(
      <DrawerProvider>
        <DrawerIndentBackground />
        <DrawerIndent>
          <Drawer open>
            <DrawerTrigger>Buka drawer</DrawerTrigger>
            <DrawerContent side="bottom">
              <DrawerHeader>
                <DrawerTitle>Judul drawer</DrawerTitle>
                <DrawerDescription>Deskripsi singkat</DrawerDescription>
              </DrawerHeader>
              <DrawerBody>
                <p>Konten drawer</p>
              </DrawerBody>
              <DrawerFooter>
                <DrawerClose>Tutup</DrawerClose>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        </DrawerIndent>
      </DrawerProvider>,
    )

    expect(lowLevelHtml).toContain('data-slot="drawer-indent-background"')
    expect(lowLevelHtml).toContain('data-slot="drawer-indent"')
    expect(lowLevelHtml).toContain('data-slot="drawer-trigger"')
    expect(lowLevelHtml).toContain('data-slot="drawer-content"')
    expect(lowLevelHtml).toContain('data-slot="drawer-swipe-handle"')
    expect(lowLevelHtml).toContain('data-slot="drawer-header"')
    expect(lowLevelHtml).toContain('data-slot="drawer-body"')
    expect(lowLevelHtml).toContain('data-slot="drawer-footer"')
    expect(lowLevelHtml).toContain('Judul drawer')
    expect(lowLevelHtml).toContain('Deskripsi singkat')
    expect(lowLevelHtml).toContain('Konten drawer')
    expect(DrawerOverlay).toBe(DrawerBackdrop)
    expect(typeof DrawerPortal).toBe('function')
    expect(typeof DrawerViewport).toBe('function')
    expect(typeof DrawerSwipeHandle).toBe('function')
    expect(typeof DrawerSwipeArea).toBe('function')
  })
})
