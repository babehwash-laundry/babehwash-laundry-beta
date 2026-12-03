import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiClientRequestError } from '@/services/http'
import { deleteOutlet, type DeleteOutletParamsDTO } from '@/services/outlets/delete'
import {
  getOutlet,
  getOutletList,
  type OutletDetailParamsDTO,
  type OutletListParamsDTO,
} from '@/services/outlets/get'
import {
  updateOutlet,
  type UpdateOutletParamsDTO,
  type UpdateOutletRequestBodyDTO,
} from '@/services/outlets/patch'
import {
  createOutlet,
  uploadOutletLogo,
  type CreateOutletParamsDTO,
  type CreateOutletRequestBodyDTO,
  type UploadOutletLogoParamsDTO,
  type UploadOutletLogoRequestBodyDTO,
} from '@/services/outlets/post'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const outletQueryKeys = {
  all: ['outlets'] as const,
  lists: () => [...outletQueryKeys.all, 'list'] as const,
  list: (organizationId: string | null, filters: Omit<OutletListParamsDTO, 'organizationId'>) =>
    [...outletQueryKeys.lists(), organizationId, filters] as const,
  details: () => [...outletQueryKeys.all, 'detail'] as const,
  detail: (organizationId: string | null, outletId: string) =>
    [...outletQueryKeys.details(), organizationId, outletId] as const,
}

function mutationErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientRequestError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export type UseOutletListOptions = Omit<OutletListParamsDTO, 'organizationId'> & {
  organizationId?: string | null
  enabled?: boolean
}

/** Fetches a paginated outlet list for the active organization. */
export function useOutletList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: UseOutletListOptions = {}) {
  const activeProfile = useSelector(profileStore.current)
  const organizationId = organizationIdOverride ?? activeProfile?.me.activeOrganizationId ?? null

  return useQuery({
    queryKey: outletQueryKeys.list(organizationId, filters),
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () => getOutletList({ organizationId, ...filters }),
  })
}

export type UseOutletDetailOptions = Omit<OutletDetailParamsDTO, 'organizationId'> & {
  organizationId?: string | null
  enabled?: boolean
}

/** Fetches a single outlet detail. */
export function useOutletDetail({
  organizationId: organizationIdOverride,
  outletId,
  enabled,
}: UseOutletDetailOptions) {
  const activeProfile = useSelector(profileStore.current)
  const organizationId = organizationIdOverride ?? activeProfile?.me.activeOrganizationId ?? null

  return useQuery({
    queryKey: outletQueryKeys.detail(organizationId, outletId),
    enabled: enabled ?? Boolean(organizationId && outletId),
    queryFn: () => getOutlet({ organizationId, outletId }),
  })
}

async function invalidateOutletQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await queryClient.invalidateQueries({ queryKey: outletQueryKeys.all })
}

/** Creates an outlet and invalidates outlet list queries. */
export function useCreateOutlet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params?: CreateOutletParamsDTO; body: CreateOutletRequestBodyDTO }) =>
      createOutlet(input),
    onSuccess: async () => {
      await invalidateOutletQueries(queryClient)
      toast.success('Outlet berhasil ditambahkan')
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Gagal menambahkan outlet'))
    },
  })
}

/** Updates an outlet and invalidates list/detail queries. */
export function useUpdateOutlet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params: UpdateOutletParamsDTO; body: UpdateOutletRequestBodyDTO }) =>
      updateOutlet(input),
    onSuccess: async () => {
      await invalidateOutletQueries(queryClient)
      toast.success('Outlet berhasil diperbarui')
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Gagal memperbarui outlet'))
    },
  })
}

/** Soft-deletes an outlet and invalidates outlet queries. */
export function useDeleteOutlet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: DeleteOutletParamsDTO) => deleteOutlet(params),
    onSuccess: async () => {
      await invalidateOutletQueries(queryClient)
      toast.success('Outlet berhasil dihapus')
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Gagal menghapus outlet'))
    },
  })
}

/** Uploads an outlet logo and invalidates outlet queries. */
export function useUploadOutletLogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      params: UploadOutletLogoParamsDTO
      body: UploadOutletLogoRequestBodyDTO
    }) => uploadOutletLogo(input),
    onSuccess: async () => {
      await invalidateOutletQueries(queryClient)
      toast.success('Logo outlet berhasil diunggah')
    },
    onError: (error) => {
      toast.error(mutationErrorMessage(error, 'Gagal mengunggah logo outlet'))
    },
  })
}
