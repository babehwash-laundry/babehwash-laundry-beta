import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  updateMember,
  type UpdateMemberParamsDTO,
  type UpdateMemberRequestBodyDTO,
} from '@/services/members/patch'

/** Updates an organization member and invalidates member and profile caches. */
export function useUpdateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params: UpdateMemberParamsDTO; body: UpdateMemberRequestBodyDTO }) =>
      updateMember(input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['members'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
      ])
    },
  })
}
