import { createApp } from './app'
import { scheduled } from './scheduled'

const app = createApp()

export default {
  fetch: app.fetch,
  scheduled,
}
