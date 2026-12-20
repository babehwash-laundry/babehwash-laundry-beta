# Babehwash Laundry — Design Identity

Identitas visual dan aturan interaksi untuk aplikasi operasional laundry multi-outlet Babehwash Laundry. Konfigurasi `shadcn/ui` memakai gaya `base-lyra` (`baseColor: "stone"`, preset baseline `b3Z4MR346a`) di atas primitif `@base-ui/react`, dengan palet OKLCH Stone + Cobalt Blue, sudut tegas (`--radius: 0rem`), dan tipografi variabel.

## Brand palette (OKLCH Stone + Cobalt Blue)

| Token                  | Light                        | Dark                         | Penggunaan                             |
| ---------------------- | ---------------------------- | ---------------------------- | -------------------------------------- |
| `--background`         | `oklch(1 0 0)`               | `oklch(0.147 0.004 49.25)`   | Latar halaman (canvas)                 |
| `--card` / `--popover` | `oklch(1 0 0)`               | `oklch(0.216 0.006 56.043)`  | Kartu, dialog, sheet, popover          |
| `--sidebar`            | `oklch(0.985 0.001 106.423)` | `oklch(0.216 0.006 56.043)`  | Permukaan navigasi utama               |
| `--primary`            | `oklch(0.488 0.243 264.376)` | `oklch(0.424 0.199 265.638)` | CTA utama, status aktif, Cobalt Blue   |
| `--primary-foreground` | `oklch(0.97 0.014 254.604)`  | `oklch(0.97 0.014 254.604)`  | Teks dan ikon di atas tombol primer    |
| `--secondary`          | `oklch(0.967 0.001 286.375)` | `oklch(0.274 0.006 286.033)` | Tombol sekunder, badge netral          |
| `--muted` / `--accent` | `oklch(0.97 0.001 106.424)`  | `oklch(0.268 0.007 34.298)`  | Well inset, baris hover, chip lembut   |
| `--foreground`         | `oklch(0.147 0.004 49.25)`   | `oklch(0.985 0.001 106.423)` | Teks utama (Stone gelap / terang)      |
| `--muted-foreground`   | `oklch(0.553 0.013 58.071)`  | `oklch(0.709 0.01 56.259)`   | Teks sekunder dan label bantuan        |
| `--border` / `--input` | `oklch(0.923 0.003 48.717)`  | `oklch(1 0 0 / 10%)` / `15%` | Garis pemisah tenang dan batas kontrol |
| `--ring`               | `oklch(0.709 0.01 56.259)`   | `oklch(0.553 0.013 58.071)`  | Indikator fokus keyboard               |

Seri grafik (`--chart-1` sampai `--chart-5`) memakai tangga warna emerald OKLCH (`oklch(0.845 0.143 164.978)` hingga `oklch(0.432 0.095 166.913)`) yang konsisten di mode terang maupun gelap.

### Semantic status

| Makna                            | Light teks / permukaan soft             | Dark teks / permukaan soft              |
| -------------------------------- | --------------------------------------- | --------------------------------------- |
| Lunas / Selesai (`success`)      | `#054D28` / `#E2F6D5`                   | `#6EE7A0` / `#133320`                   |
| DP / Void pending / Stok menipis | `#7A4A00` / `#FFF7D7` (`warning`)       | `#FDE047` / `#33290E`                   |
| Produksi / Kurir (`info`)        | `#0B4C72` / `#E0F7F7`                   | `#7DD3FC` / `#102E40`                   |
| Void / Gagal (`destructive`)     | `oklch(0.577 0.245 27.325)` / `#FCE8E8` | `oklch(0.704 0.191 22.216)` / `#3A1619` |

Token `--income` dan `--capital` mengikuti pasangan hijau dan biru semantik yang sama untuk metrik keuangan kasir dan laporan omzet, dengan kontras WCAG AA di mode terang maupun gelap.

## Corner geometry (`base-lyra`)

- Radius dasar ditetapkan `--radius: 0rem` untuk siluet operasional yang tajam, bersih, dan padat informasi.
- Seluruh skala turunan di `@theme inline` (`--radius-sm` hingga `--radius-4xl`) dihitung proporsional terhadap `var(--radius)` (`0.6x` sampai `2.6x`), sehingga kartu, tabel, dialog, input, dan tombol tampil presisi dengan sudut `0rem`.
- Pengecualian bentuk penuh (`rounded-full`) hanya digunakan bila memiliki fungsi semantik yang jelas seperti avatar pengguna, indikator titik status, atau track switch.

## Typography

- Heading & Display (`--font-heading`, `--font-display`): `DM Sans Variable` dengan fallback `Nunito Sans Variable` untuk judul shell, nama brand, metrik utama, dan heading halaman.
- Body (`--font-sans`): `Nunito Sans Variable`, ukuran teks body minimum `14px`.
- Angka nominal IDR, berat KG, dan kode SKU/Order wajib memakai `tabular-nums`.
- Locale format: `id-ID`, zona waktu `Asia/Jakarta`, mata uang `IDR` (scale `0`).

## Surface hierarchy

1. **Canvas** — latar aplikasi (`background`).
2. **Raised surface** — sidebar (`sidebar`), header sticky, dan kartu interaksi (`card`) yang dipisahkan oleh garis `border` Stone tipis.
3. **Overlay** — dialog, sheet, dan menu melayang (`popover`) dengan batas tegas dan bayangan terkendali.
4. **Inset well** — area filter, ringkasan, atau daftar di dalam panel (`muted` / `accent`) tanpa menumpuk kartu di dalam kartu.

Hindari tumpukan kartu berlapis. Garis batas atau bayangan hanya dipakai ketika memisahkan zona interaksi yang berbeda.

## Tactile interaction

- Tombol primer: fill Cobalt Blue (`primary`) dengan kontras teks terang, transisi hover/press yang lugas, tanpa efek pendar berlebih.
- Tombol sekunder/outline/ghost: permukaan Stone tenang dengan garis batas `border` presisi.
- Touch target mobile (Kasir, Workshop, Kurir): minimum `44×44px`.
- Feedback tekan: respons taktil halus pada kontrol aktif dan tetap menghormati `prefers-reduced-motion`.
- Fokus keyboard: outline `2px solid var(--ring)` dengan `outline-offset: 2px` yang jelas di semua kontrol interaktif.

## Ergonomi per role

### Owner / Admin (desktop-first)

- Shell `sidebar-07` di viewport `>= md`, fallback bottom-nav di mobile.
- Menu mencakup Dashboard, Core Data (`/master/*`), Transaksi, Pelanggan, POS, Produksi, Kurir, dan Pengaturan.
- KPI dan tabel memakai `tabular-nums`; filter server-side tanpa memuat seluruh dataset.

### Cashier (mobile/tablet-first)

- Bottom-nav + sheet; CTA utama berada di thumb-zone bawah.
- Alur POS linear: pelanggan → layanan/item → pembayaran → cetak/kirim nota.
- Input cepat nomor WA dan pencarian pelanggan tanpa lompatan fokus keyboard berlebih.

### Workshop (mobile satu tangan)

- Bottom-nav dengan aksi utama **Scan QR** yang mudah dijangkau.
- Checklist tahapan produksi besar, satu kolom; timestamp dan kode rak jelas terbaca.
- Hindari kontrol kecil di sudut atas layar.

### Courier (mobile lapangan)

- Kartu tugas satu tangan: jemput/antar, status, COD.
- Upload foto bukti dan pelunasan COD di layar yang sama tanpa navigasi dalam.
- Kontras tinggi untuk keterbacaan luar ruangan; permukaan `info-soft` untuk status tugas aktif.

### Viewer

- Akses baca terbatas pada dashboard dan master yang diizinkan; tanpa mutasi operasional.

## Print & thermal

- Mode cetak thermal 58mm / 80mm memakai `@media print` dengan `tabular-nums` untuk nota kasir dan label produksi.
- Web Bluetooth ESC/POS adalah jalur utama di Chrome Android; fallback print CSS wajib tetap tersedia.

## Accessibility

- Kontras teks body dan kontrol interaktif memenuhi WCAG AA pada mode terang dan gelap.
- Label status tidak hanya mengandalkan warna; selalu sertakan teks status atau ikon bermakna.
- Jangan mengandalkan hover saja untuk aksi kritis di perangkat sentuh.
