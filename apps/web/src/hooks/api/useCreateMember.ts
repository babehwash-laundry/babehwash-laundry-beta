import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  createMember,
  type CreateMemberParamsDTO,
  type CreateMemberRequestBodyDTO,
} from '@/services/members/post'

/** Creates a new organization member and invalidates the member list cache. */
export function useCreateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { params?: CreateMemberParamsDTO; body: CreateMemberRequestBodyDTO }) =>
      createMember(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['members'] })
    },
  })
}
