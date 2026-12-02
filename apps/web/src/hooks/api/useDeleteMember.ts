import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deleteMember, type DeleteMemberParamsDTO } from '@/services/members/delete'

/** Removes an organization member and invalidates the member list cache. */
export function useDeleteMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (params: DeleteMemberParamsDTO) => deleteMember(params),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['members'] })
    },
  })
}
