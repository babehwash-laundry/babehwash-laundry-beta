import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAppProfile } from '@/lib/use-app-profile'

export const Route = createFileRoute('/_app/')({
  head: () => ({
    meta: [{ title: 'Babehwash Laundry Beta' }],
  }),
  component: StarterHomePage,
})

function StarterHomePage() {
  const { me } = useAppProfile()
  const activeOrg =
    me?.memberships.find((m) => m.organizationId === me.activeOrganizationId)?.organizationName ??
    'Babehwash Laundry Beta'

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <PageHeader title="Beranda" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Organisasi</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tracking-tight">{activeOrg}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">Status akun</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tracking-tight">Aktif</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Siap dibangun
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Ganti halaman ini dengan beranda publik, workspace, atau tampilan utama sesuai ide
              aplikasi Anda.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
