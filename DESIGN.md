# Babehwash Laundry — Design Identity

Identitas visual dan aturan interaksi untuk aplikasi operasional laundry multi-outlet Babehwash Laundry. Preset baseline `shadcn/ui` `b3Z4MR346a` tetap dipakai; token di bawah ini menyesuaikan palet brand laundry yang segar dan bersih.

## Brand palette

| Token        | Light                      | Dark      | Penggunaan                   |
| ------------ | -------------------------- | --------- | ---------------------------- |
| Canvas       | `#F8FAFC`                  | `#0F172A` | Latar halaman                |
| Surface      | `#FFFFFF`                  | `#1E293B` | Kartu, sheet, panel          |
| Primary      | `#0284C7` (Fresh Cerulean) | `#38BDF8` | CTA utama, fokus, brand mark |
| Primary soft | `#E0F2FE` (Soft Mist Cyan) | `#0C4A6E` | Chip aktif, highlight lembut |
| Foreground   | `#0F172A`                  | `#F8FAFC` | Teks utama                   |
| Muted        | `#64748B`                  | `#94A3B8` | Teks sekunder                |
| Border       | `#E2E8F0`                  | `#334155` | Garis pemisah tenang         |

### Semantic status

| Makna                            | Warna             | Soft surface |
| -------------------------------- | ----------------- | ------------ |
| Lunas / Selesai                  | Emerald `#059669` | `#D1FAE5`    |
| DP / Void pending / Stok menipis | Amber `#D97706`   | `#FEF3C7`    |
| Produksi / Kurir                 | Sky `#0284C7`     | `#E0F2FE`    |
| Void / Gagal                     | Rose `#E11D48`    | `#FFE4E6`    |

Dark mode memakai pasangan soft yang lebih gelap agar kontras tetap WCAG AA pada teks status.

## Typography

- Display: Plus Jakarta Sans (judul shell, nama brand, heading halaman).
- Body: Inter, ukuran minimum `14px`.
- Angka nominal IDR, berat KG, dan kode SKU/Order memakai `tabular-nums`.
- Locale format: `id-ID`, zona waktu `Asia/Jakarta`, mata uang `IDR` (scale `0`).

## Surface hierarchy

1. **Canvas** — latar aplikasi (`background`).
2. **Raised surface** — sidebar, header sticky, kartu interaksi (`card` / `sidebar`).
3. **Overlay** — dialog, bottom sheet, popover (`popover`) dengan border tipis dan bayangan ringan.
4. **Inset well** — area input/daftar di dalam sheet (`muted` / soft primary) tanpa kartu berlapis.

Hindari tumpukan kartu di dalam kartu. Border atau bayangan hanya dipakai jika memisahkan zona interaksi.

## Tactile interaction

- Tombol primer: fill Cerulean, press state sedikit lebih gelap, tanpa glow berlebih.
- Tombol sekunder/ghost: permukaan tenang dengan border halus.
- Touch target mobile (Kasir, Workshop, Kurir): minimum `44×44px`.
- Feedback tekan: `active:scale-[0.98]` atau setara, hormati `prefers-reduced-motion`.
- Fokus keyboard: ring Cerulean yang jelas di semua kontrol.

## Ergonomi per role

### Owner / Admin (desktop-first)

- Shell `sidebar-07` di viewport `>= md`, fallback bottom-nav di mobile.
- Menu mencakup Dashboard, Core Data (`/master/*`), Transaksi, Pelanggan, POS, Produksi, Kurir, dan Pengaturan.
- KPI dan tabel memakai `tabular-nums`; filter server-side tanpa memuat seluruh dataset.

### Cashier (mobile/tablet-first)

- Bottom-nav + bottom sheet; CTA utama di thumb-zone bawah.
- Alur POS linear: pelanggan → layanan/item → pembayaran → cetak/kirim nota.
- Input cepat nomor WA dan pencarian pelanggan tanpa keyboard jump berlebih.

### Workshop (mobile satu tangan)

- Bottom-nav dengan tombol tengah **Scan QR**.
- Checklist tahapan produksi besar, satu kolom; timestamp dan kode rak jelas terbaca.
- Hindari kontrol kecil di sudut atas layar.

### Courier (mobile lapangan)

- Kartu tugas satu tangan: jemput/antar, status, COD.
- Upload foto bukti dan pelunasan COD di layar yang sama tanpa navigasi dalam.
- Kontras tinggi untuk dibaca di luar ruangan; soft sky untuk status aktif.

### Viewer

- Akses baca terbatas pada dashboard dan master yang diizinkan; tanpa mutasi operasional.

## Print & thermal

- Mode cetak thermal 58mm / 80mm memakai `@media print` dengan tipografi mono/tabular untuk nota dan label.
- Web Bluetooth ESC/POS adalah jalur utama di Chrome Android; fallback print CSS wajib tetap tersedia.

## Accessibility

- Kontras teks body dan kontrol interaktif memenuhi WCAG AA.
- Label status tidak hanya mengandalkan warna; sertakan teks atau ikon bermakna.
- Jangan mengandalkan hover saja untuk aksi kritis di perangkat sentuh.
