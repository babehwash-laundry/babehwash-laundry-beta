import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import type { UpdateProfileRequestBodyDTO } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { writeCachedMeSnapshot } from './me'
import { ApiClientRequestError } from '@/services/http'
import { deleteAvatar as deleteAvatarRequest } from '@/services/me/delete'
import { updateProfile as updateProfileRequest } from '@/services/me/patch'
import { uploadAvatar as uploadAvatarRequest } from '@/services/me/post'
import { sessionStore } from '@/stores/session'

export class ProfileApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ProfileApiError'
  }
}

function assertAuthenticatedSession(): void {
  const session = sessionStore.current.peek()
  if (!session) {
    throw new ProfileApiError(401, 'unauthorized', 'Sesi berakhir. Silakan masuk kembali.')
  }
}

async function runProfileCall(executor: () => Promise<MeResponseDTO>): Promise<MeResponseDTO> {
  assertAuthenticatedSession()
  try {
    const updatedMe = await executor()
    writeCachedMeSnapshot(updatedMe)
    return updatedMe
  } catch (error) {
    if (error instanceof ApiClientRequestError) {
      throw new ProfileApiError(error.status, error.code, error.message)
    }
    if (error instanceof z.core.$ZodError) {
      throw new ProfileApiError(500, 'invalid_response', 'Respons profil tidak valid.')
    }
    throw new ProfileApiError(0, 'network_error', 'Gagal terhubung ke server.')
  }
}

export async function updateProfile(body: UpdateProfileRequestBodyDTO): Promise<MeResponseDTO> {
  return await runProfileCall(() => updateProfileRequest(body))
}

export async function uploadAvatar(file: File): Promise<MeResponseDTO> {
  return await runProfileCall(() => uploadAvatarRequest({ file }))
}

export async function deleteAvatar(): Promise<MeResponseDTO> {
  return await runProfileCall(() => deleteAvatarRequest())
}
