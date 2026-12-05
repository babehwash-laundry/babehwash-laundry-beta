import type { RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import { DownloadIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Can } from '@/components/auth/access'
import { Button } from '@/components/ui/button'
import type { AppAction } from '@/lib/access'

export function WriteButton({
  role,
  action,
  label,
  notice,
}: {
  role: RoleDTO | null
  action: AppAction
  label: string
  notice: string
}) {
  const [message, setMessage] = useState<string | null>(null)

  const showNotice = () => {
    setMessage(notice)
  }

  const statusMessage = message ? (
    <p role="status" className="text-sm text-muted-foreground">
      {message}
    </p>
  ) : null

  return (
    <Can role={role} action={action}>
      <div className="flex flex-col items-start gap-1">
        <Button type="button" onClick={showNotice}>
          <PlusIcon aria-hidden className="size-4" />
          {label}
        </Button>
        {statusMessage}
      </div>
    </Can>
  )
}

export function ExportButton({ role, action }: { role: RoleDTO | null; action: AppAction }) {
  const [message, setMessage] = useState<string | null>(null)

  const showExportNotice = () => {
    setMessage('Ekspor CSV menyusul.')
  }

  const statusMessage = message ? (
    <p role="status" className="text-sm text-muted-foreground">
      {message}
    </p>
  ) : null

  return (
    <Can role={role} action={action}>
      <div className="flex flex-col items-start gap-1">
        <Button type="button" variant="outline" onClick={showExportNotice}>
          <DownloadIcon aria-hidden className="size-4" />
          Ekspor CSV
        </Button>
        {statusMessage}
      </div>
    </Can>
  )
}

export function RowActions({
  role,
  action,
  name,
}: {
  role: RoleDTO | null
  action: AppAction
  name: string
}) {
  return (
    <Can role={role} action={action}>
      <div className="flex gap-1">
        <Button type="button" variant="ghost" size="icon" aria-label={`Ubah ${name}`}>
          <PencilIcon aria-hidden className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${name}`}>
          <Trash2Icon aria-hidden className="size-4" />
        </Button>
      </div>
    </Can>
  )
}
