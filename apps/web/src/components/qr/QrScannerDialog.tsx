import { CameraOffIcon, ScanLineIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { FormDrawer } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike

function getBarcodeDetector(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null
  const ctor = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
  return ctor ?? null
}

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type QrScannerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with scanned or manually entered order / QR payload. */
  onDetected: (value: string) => void
  title?: string
  description?: string
}

export function QrScannerDialog({
  open,
  onOpenChange,
  onDetected,
  title = 'Scan QR order',
  description = 'Arahkan kamera ke QR pada label produksi, atau masukkan kode secara manual.',
}: QrScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const inputId = useId()
  const isClient = useIsClient()

  const [manualCode, setManualCode] = useState('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraReady, setCameraReady] = useState(false)

  const detectorSupported = isClient && Boolean(getBarcodeDetector())

  function changeOpen(next: boolean) {
    if (!next) {
      setManualCode('')
      setCameraError(null)
      setCameraReady(false)
    }
    onOpenChange(next)
  }

  useEffect(() => {
    if (!open) return

    let cancelled = false
    const Detector = getBarcodeDetector()

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraError('Kamera tidak tersedia di perangkat ini. Gunakan input manual.')
        }
        return
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play()
          if (!cancelled) setCameraReady(true)
        }

        if (!Detector) return
        const detector = new Detector({ formats: ['qr_code'] })

        const tick = async () => {
          if (cancelled) return
          const currentVideo = videoRef.current
          if (currentVideo && currentVideo.readyState >= 2) {
            try {
              const codes = await detector.detect(currentVideo)
              const value = codes.find((item) => item.rawValue?.trim())?.rawValue?.trim()
              if (value) {
                onDetected(value)
                onOpenChange(false)
                return
              }
            } catch {
              // Keep scanning; some frames can fail decode.
            }
          }
          timerRef.current = window.setTimeout(() => {
            void tick()
          }, 250)
        }
        void tick()
      } catch {
        if (!cancelled) {
          setCameraError('Tidak bisa mengakses kamera. Izinkan akses atau masukkan kode manual.')
        }
      }
    }

    void startCamera()

    return () => {
      cancelled = true
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      const stream = streamRef.current
      if (stream) {
        for (const track of stream.getTracks()) track.stop()
        streamRef.current = null
      }
    }
  }, [open, onDetected, onOpenChange])

  function submitManual() {
    const value = manualCode.trim()
    if (!value) return
    onDetected(value)
    changeOpen(false)
  }

  const cameraStatus = cameraError ? (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-muted/60 px-4 py-8 text-center">
      <CameraOffIcon className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{cameraError}</p>
    </div>
  ) : (
    <div className="relative overflow-hidden rounded-xl bg-black">
      <video
        ref={videoRef}
        className={cn('aspect-4/3 w-full object-cover', !cameraReady && 'min-h-48 opacity-40')}
        muted
        playsInline
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex size-44 items-center justify-center rounded-2xl border-2 border-white/80">
          <ScanLineIcon className="size-8 text-white/90" aria-hidden="true" />
        </div>
      </div>
      {!detectorSupported && cameraReady ? (
        <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-center text-sm text-white">
          Pemindai otomatis tidak tersedia. Gunakan input manual di bawah.
        </p>
      ) : null}
    </div>
  )

  return (
    <FormDrawer
      open={open}
      onOpenChange={changeOpen}
      title={title}
      description={description}
      side="responsive"
      size="md"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => changeOpen(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            onClick={submitManual}
            disabled={!manualCode.trim()}
          >
            Gunakan kode
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {cameraStatus}
        <div className="space-y-2">
          <Label htmlFor={inputId}>Kode order / QR</Label>
          <Input
            id={inputId}
            value={manualCode}
            placeholder="Contoh: BW-CIP-0001"
            autoComplete="off"
            onChange={(event) => setManualCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submitManual()
              }
            }}
          />
        </div>
      </div>
    </FormDrawer>
  )
}
