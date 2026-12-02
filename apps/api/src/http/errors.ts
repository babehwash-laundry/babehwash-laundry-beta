import { ApiErrorDTOSchema, type ApiErrorDTO } from '@babehwash-laundry-beta/shared/api-error'
import type { z } from 'zod/v4-mini'

export class RepositoryError extends Error {
  constructor(
    readonly code: 'conflict' | 'not_found',
    message: string,
  ) {
    super(message)
    this.name = 'RepositoryError'
  }
}

export function errorBody(code: string, message: string): ApiErrorDTO {
  return ApiErrorDTOSchema.parse({
    error: { code, message },
  })
}

export function formatZodError(error: z.core.$ZodError) {
  return error.issues
    .map((issue) => {
      const path = issue.path.join('.')
      return path.length > 0 ? `${path}: ${issue.message}` : issue.message
    })
    .join('; ')
}

const ruleMessages: Array<[string, string]> = [
  ['accounts_bank_details', 'Data bank tidak sesuai jenis akun'],
  ['attachments_size_limit', 'Ukuran lampiran melebihi 2 MB'],
  [
    'jenis transaksi harus sama dengan jenis kategori',
    'jenis transaksi harus sama dengan jenis kategori',
  ],
  ['kategori tidak ditemukan', 'kategori tidak ditemukan'],
  ['kategori milik organisasi lain', 'kategori milik organisasi lain'],
  ['akun tidak ditemukan', 'akun tidak ditemukan'],
  ['akun milik organisasi lain', 'akun milik organisasi lain'],
  ['akun masih dipakai organisasi lain', 'akun masih dipakai organisasi lain'],
  ['pemilik modal harus owner organisasi', 'pemilik modal harus owner organisasi'],
  ['kategori tagihan tidak ditemukan', 'kategori tagihan tidak ditemukan'],
  ['kategori tagihan milik organisasi lain', 'kategori tagihan milik organisasi lain'],
  ['jenis kategori tidak sesuai dengan tagihan', 'jenis kategori tidak sesuai dengan tagihan'],
  [
    'lampiran harus satu organisasi dengan transaksi',
    'lampiran harus satu organisasi dengan transaksi',
  ],
  ['transaksi lampiran tidak ditemukan', 'transaksi lampiran tidak ditemukan'],
  [
    'kategori masih dipakai dengan jenis atau organisasi yang berbeda',
    'kategori masih dipakai dengan jenis atau organisasi yang berbeda',
  ],
  ['piutang tidak ditemukan', 'piutang tidak ditemukan'],
  ['hutang tidak ditemukan', 'hutang tidak ditemukan'],
  ['transaksi pelunasan tidak ditemukan', 'transaksi pelunasan tidak ditemukan'],
  ['pelunasan piutang harus transaksi pemasukan', 'pelunasan piutang harus transaksi pemasukan'],
  ['pelunasan hutang harus transaksi pengeluaran', 'pelunasan hutang harus transaksi pengeluaran'],
  ['pelunasan piutang lintas organisasi', 'pelunasan piutang lintas organisasi'],
  ['pelunasan hutang lintas organisasi', 'pelunasan hutang lintas organisasi'],
  ['nilai pelunasan harus sama dengan transaksi', 'nilai pelunasan harus sama dengan transaksi'],
  ['total pelunasan melebihi nilai piutang', 'total pelunasan melebihi nilai piutang'],
  ['total pelunasan melebihi nilai hutang', 'total pelunasan melebihi nilai hutang'],
  ['transaksi hasil pelunasan tidak dapat diubah', 'Transaksi hasil pelunasan tidak dapat diubah'],
  ['organisasi harus tetap punya owner', 'Organisasi harus tetap punya owner'],
]

export function databaseRuleMessage(error: unknown) {
  const seen = new Set<unknown>()
  let current = error

  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current)
    const record = current as { code?: unknown; message?: unknown; cause?: unknown }
    const message = typeof record.message === 'string' ? record.message : ''
    const code = record.code
    if (code === '23514' || code === 'P0001' || message.length > 0) {
      const match = ruleMessages.find(([needle]) => message.includes(needle))
      if (match) return match[1]
    }
    if (!('cause' in record)) return null
    current = record.cause
  }

  return null
}

export function isConstraintError(error: unknown, code: '23001' | '23503' | '23505') {
  const seen = new Set<unknown>()
  let current = error

  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current)
    if ('code' in current && current.code === code) return true
    if (!('cause' in current)) return false
    current = current.cause
  }

  return false
}
