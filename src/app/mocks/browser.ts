import { setupWorker } from 'msw/browser'
import { datesHandlers } from './datesHandlers'
import { expenseHandlers } from './expenseHandlers'
import { handlers } from './handlers'
import { notificationHandlers } from './notificationHandlers'
import { tripDateHandlers } from './tripDateHandlers'

export const worker = setupWorker(
  ...handlers,
  ...expenseHandlers,
  ...datesHandlers,
  ...notificationHandlers,
  ...tripDateHandlers,
)
