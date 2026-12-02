import { useMutation, useQueryClient } from '@tanstack/react-query'
import { writeCachedMeSnapshot } from '@/lib/me'
import { deleteAvatar } from '@/services/me/delete'
import { updateProfile, type UpdateProfileRequestBodyDTO } from '@/services/me/patch'
import { uploadAvatar, type UploadAvatarRequestBodyDTO } from '@/services/me/post'

/** Mutates the authenticated user's profile and refreshes the `['me']` query cache. */
export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateProfileRequestBodyDTO) => updateProfile(body),
    onSuccess: async (updatedMe) => {
      writeCachedMeSnapshot(updatedMe)
      await queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

/** Uploads a new custom avatar image and refreshes the `['me']` query cache. */
export function useUploadProfileAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UploadAvatarRequestBodyDTO) => uploadAvatar(body),
    onSuccess: async (updatedMe) => {
      writeCachedMeSnapshot(updatedMe)
      await queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

/** Removes the user's custom avatar image and refreshes the `['me']` query cache. */
export function useDeleteProfileAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteAvatar(),
    onSuccess: async (updatedMe) => {
      writeCachedMeSnapshot(updatedMe)
      await queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
