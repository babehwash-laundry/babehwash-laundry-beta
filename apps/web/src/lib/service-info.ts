import { HealthResponseDTOSchema } from '@babehwash-laundry-beta/shared/health'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'

const getWebHealth = createServerFn({ method: 'GET' }).handler(() => {
  return HealthResponseDTOSchema.parse({
    status: 'ok',
    service: 'web',
  })
})

export const webHealthQuery = queryOptions({
  queryKey: ['health', 'web'],
  queryFn: () => getWebHealth(),
})
