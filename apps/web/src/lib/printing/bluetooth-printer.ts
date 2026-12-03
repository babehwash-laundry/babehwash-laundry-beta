import type { BluetoothPrinterSupport } from './types'

/** Common BLE UART / thermal printer service UUIDs. */
const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
] as const

const CHUNK_SIZE = 180

type BluetoothRemoteGATTCharacteristicLike = {
  properties: {
    write?: boolean
    writeWithoutResponse?: boolean
  }
  writeValue(value: ArrayBuffer): Promise<void>
  writeValueWithoutResponse?(value: ArrayBuffer): Promise<void>
  writeValueWithResponse?(value: ArrayBuffer): Promise<void>
}

type BluetoothRemoteGATTServiceLike = {
  getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristicLike[]>
}

type BluetoothRemoteGATTServerLike = {
  connected: boolean
  connect(): Promise<BluetoothRemoteGATTServerLike>
  disconnect(): void
  getPrimaryServices(): Promise<BluetoothRemoteGATTServiceLike[]>
  getPrimaryService(service: string): Promise<BluetoothRemoteGATTServiceLike>
}

type BluetoothDeviceLike = {
  id: string
  name?: string | null
  gatt?: BluetoothRemoteGATTServerLike
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void
}

type BluetoothRequestDeviceOptionsLike = {
  acceptAllDevices?: boolean
  optionalServices?: string[]
  filters?: Array<{ services?: string[]; namePrefix?: string }>
}

type NavigatorBluetoothLike = {
  getAvailability?: () => Promise<boolean>
  requestDevice: (options: BluetoothRequestDeviceOptionsLike) => Promise<BluetoothDeviceLike>
}

export type SelectedBluetoothPrinter = {
  id: string
  name: string
}

export type BluetoothPrinterSession = {
  device: SelectedBluetoothPrinter
  write(data: Uint8Array): Promise<void>
  disconnect(): Promise<void>
}

export class BluetoothPrinterError extends Error {
  readonly code:
    | 'unsupported'
    | 'unavailable'
    | 'cancelled'
    | 'connect_failed'
    | 'write_failed'
    | 'no_characteristic'

  constructor(code: BluetoothPrinterError['code'], message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'BluetoothPrinterError'
    this.code = code
  }
}

function getBluetoothApi(): NavigatorBluetoothLike | null {
  if (typeof navigator === 'undefined') return null
  const maybe = (navigator as Navigator & { bluetooth?: NavigatorBluetoothLike }).bluetooth
  return maybe ?? null
}

function isSecureContext(): boolean {
  if (typeof window === 'undefined') return false
  return window.isSecureContext === true
}

/** Honest support detection for Web Bluetooth ESC/POS printing. */
export function detectBluetoothPrinterSupport(): BluetoothPrinterSupport {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      reason: 'Bluetooth printer hanya tersedia di browser.',
    }
  }

  if (!isSecureContext()) {
    return {
      supported: false,
      reason: 'Web Bluetooth membutuhkan HTTPS atau localhost.',
    }
  }

  const bluetooth = getBluetoothApi()
  if (!bluetooth || typeof bluetooth.requestDevice !== 'function') {
    return {
      supported: false,
      reason:
        'Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome di Android, atau cetak lewat Print Thermal.',
    }
  }

  return { supported: true, reason: null }
}

let selectedDevice: BluetoothDeviceLike | null = null
let selectedCharacteristic: BluetoothRemoteGATTCharacteristicLike | null = null

export function getSelectedBluetoothPrinter(): SelectedBluetoothPrinter | null {
  if (!selectedDevice) return null
  return {
    id: selectedDevice.id,
    name: selectedDevice.name?.trim() || 'Printer Bluetooth',
  }
}

export function clearSelectedBluetoothPrinter(): void {
  selectedDevice = null
  selectedCharacteristic = null
}

async function pickWritableCharacteristic(
  server: BluetoothRemoteGATTServerLike,
): Promise<BluetoothRemoteGATTCharacteristicLike> {
  const tried = new Set<string>()

  for (const serviceUuid of PRINTER_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(serviceUuid)
      tried.add(serviceUuid)
      const characteristics = await service.getCharacteristics()
      const writable = characteristics.find(
        (item) => item.properties.write || item.properties.writeWithoutResponse,
      )
      if (writable) return writable
    } catch {
      // Try next known service.
    }
  }

  try {
    const services = await server.getPrimaryServices()
    for (const service of services) {
      const characteristics = await service.getCharacteristics()
      const writable = characteristics.find(
        (item) => item.properties.write || item.properties.writeWithoutResponse,
      )
      if (writable) return writable
    }
  } catch {
    // Fall through to error.
  }

  throw new BluetoothPrinterError(
    'no_characteristic',
    `Tidak menemukan karakteristik tulis pada printer Bluetooth${tried.size ? ` (service dicoba: ${[...tried].join(', ')})` : ''}.`,
  )
}

function toArrayBuffer(chunk: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(chunk.byteLength)
  copy.set(chunk)
  return copy.buffer
}

async function writeChunk(
  characteristic: BluetoothRemoteGATTCharacteristicLike,
  chunk: Uint8Array,
): Promise<void> {
  const payload = toArrayBuffer(chunk)
  if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
    await characteristic.writeValueWithoutResponse(payload)
    return
  }
  if (characteristic.properties.write && characteristic.writeValueWithResponse) {
    await characteristic.writeValueWithResponse(payload)
    return
  }
  await characteristic.writeValue(payload)
}

async function writeInChunks(
  characteristic: BluetoothRemoteGATTCharacteristicLike,
  data: Uint8Array,
): Promise<void> {
  for (let offset = 0; offset < data.length; offset += CHUNK_SIZE) {
    const chunk = data.subarray(offset, offset + CHUNK_SIZE)
    await writeChunk(characteristic, chunk)
  }
}

async function ensureConnected(device: BluetoothDeviceLike): Promise<{
  server: BluetoothRemoteGATTServerLike
  characteristic: BluetoothRemoteGATTCharacteristicLike
}> {
  if (!device.gatt) {
    throw new BluetoothPrinterError('connect_failed', 'Perangkat Bluetooth tidak memiliki GATT.')
  }

  const server = device.gatt.connected ? device.gatt : await device.gatt.connect()
  const characteristic =
    selectedDevice?.id === device.id && selectedCharacteristic
      ? selectedCharacteristic
      : await pickWritableCharacteristic(server)

  selectedDevice = device
  selectedCharacteristic = characteristic
  return { server, characteristic }
}

/** Prompt the user to pick a BLE printer and keep it as the selected device. */
export async function connectBluetoothPrinter(): Promise<BluetoothPrinterSession> {
  const support = detectBluetoothPrinterSupport()
  if (!support.supported) {
    throw new BluetoothPrinterError(
      'unsupported',
      support.reason ?? 'Web Bluetooth tidak didukung.',
    )
  }

  const bluetooth = getBluetoothApi()
  if (!bluetooth) {
    throw new BluetoothPrinterError('unsupported', 'Web Bluetooth tidak tersedia.')
  }

  if (typeof bluetooth.getAvailability === 'function') {
    try {
      const available = await bluetooth.getAvailability()
      if (!available) {
        throw new BluetoothPrinterError(
          'unavailable',
          'Bluetooth perangkat tidak aktif atau tidak tersedia.',
        )
      }
    } catch (error) {
      if (error instanceof BluetoothPrinterError) throw error
      // Some browsers throw on getAvailability; continue to requestDevice.
    }
  }

  let device: BluetoothDeviceLike
  try {
    device = await bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [...PRINTER_SERVICE_UUIDS],
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/cancel/i.test(message)) {
      throw new BluetoothPrinterError('cancelled', 'Pemilihan printer dibatalkan.', {
        cause: error,
      })
    }
    throw new BluetoothPrinterError(
      'connect_failed',
      'Gagal memilih printer Bluetooth. Gunakan Print Thermal sebagai cadangan.',
      { cause: error },
    )
  }

  try {
    const { characteristic } = await ensureConnected(device)
    return {
      device: {
        id: device.id,
        name: device.name?.trim() || 'Printer Bluetooth',
      },
      async write(data) {
        try {
          const live = await ensureConnected(device)
          await writeInChunks(live.characteristic ?? characteristic, data)
        } catch (error) {
          throw new BluetoothPrinterError(
            'write_failed',
            'Gagal mengirim data ke printer Bluetooth. Coba lagi atau gunakan Print Thermal.',
            { cause: error },
          )
        }
      },
      async disconnect() {
        try {
          device.gatt?.disconnect()
        } finally {
          if (selectedDevice?.id === device.id) {
            clearSelectedBluetoothPrinter()
          }
        }
      },
    }
  } catch (error) {
    if (error instanceof BluetoothPrinterError) throw error
    throw new BluetoothPrinterError(
      'connect_failed',
      'Gagal terhubung ke printer Bluetooth. Gunakan Print Thermal sebagai cadangan.',
      { cause: error },
    )
  }
}

/**
 * Print ESC/POS bytes. Reuses the selected device when still connected;
 * otherwise opens the Bluetooth picker.
 */
export async function printEscPosOverBluetooth(
  data: Uint8Array,
): Promise<SelectedBluetoothPrinter> {
  const support = detectBluetoothPrinterSupport()
  if (!support.supported) {
    throw new BluetoothPrinterError(
      'unsupported',
      support.reason ?? 'Web Bluetooth tidak didukung.',
    )
  }

  if (selectedDevice) {
    try {
      const { characteristic } = await ensureConnected(selectedDevice)
      await writeInChunks(characteristic, data)
      return {
        id: selectedDevice.id,
        name: selectedDevice.name?.trim() || 'Printer Bluetooth',
      }
    } catch {
      clearSelectedBluetoothPrinter()
    }
  }

  const session = await connectBluetoothPrinter()
  await session.write(data)
  return session.device
}
