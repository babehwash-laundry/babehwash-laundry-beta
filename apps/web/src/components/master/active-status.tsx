import { Badge } from '@/components/ui/badge'

/** Compact active/inactive status pill for master data rows. */
export function ActiveStatus({ active }: { active: boolean }) {
  if (active) {
    return <Badge variant="income">Aktif</Badge>
  }
  return <Badge variant="muted">Nonaktif</Badge>
}
