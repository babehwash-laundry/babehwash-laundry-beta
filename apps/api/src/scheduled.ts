import type { ApiEnv } from './env'
import { createMailer } from './services/mailer'

type Bindings = ApiEnv['Bindings']

/** Cron entry point. Configure triggers in wrangler.jsonc (`triggers.crons`). */
export async function scheduled(
  controller: ScheduledController,
  env: Bindings,
  ctx: ExecutionContext,
): Promise<void> {
  const mailer = createMailer(env)
  const startedAt = Date.now()
  console.log(
    JSON.stringify({
      event: 'cron.start',
      cron: controller.cron,
      scheduledTime: controller.scheduledTime,
    }),
  )
  ctx.waitUntil(
    (async () => {
      try {
        // Add scheduled jobs here, e.g. await mailer.send({...}).
        void mailer
        console.log(
          JSON.stringify({ event: 'cron.done', cron: controller.cron, ms: Date.now() - startedAt }),
        )
      } catch (error) {
        console.error(
          JSON.stringify({ event: 'cron.error', cron: controller.cron, error: String(error) }),
        )
        throw error
      }
    })(),
  )
}
