import { delay, http, HttpResponse } from 'msw'
import { API_URL } from '../../shared/config/env'
import { currentUser } from './db'
import { getNotificationItems, getNotificationRecords } from './notificationDb'

const url = (path: string) => `${API_URL}${path}`
const unauthorized = () => HttpResponse.json({ detail: 'Не авторизован' }, { status: 401 })

function unreadCount(userId: string) {
  return getNotificationRecords(userId).filter((item) => item.read_at === null).length
}

export const notificationHandlers = [
  http.get(url('/notifications'), async ({ request }) => {
    await delay(220)
    const user = currentUser()
    if (!user) return unauthorized()

    const requestedLimit = Number(new URL(request.url).searchParams.get('limit') ?? 50)
    const limit =
      Number.isInteger(requestedLimit) && requestedLimit > 0
        ? Math.min(requestedLimit, 100)
        : 50

    const items = getNotificationItems(user.id).slice(0, limit)
    return HttpResponse.json({ items, unread_count: unreadCount(user.id) })
  }),

  http.patch(url('/notifications/:notificationId/read'), async ({ params }) => {
    await delay(160)
    const user = currentUser()
    if (!user) return unauthorized()

    const item = getNotificationRecords(user.id).find(
      (notification) => notification.id === String(params.notificationId),
    )
    if (!item) {
      return HttpResponse.json({ detail: 'Уведомление не найдено' }, { status: 404 })
    }

    item.read_at ??= new Date().toISOString()
    return new HttpResponse(null, { status: 204 })
  }),

  http.patch(url('/notifications/read-all'), async () => {
    await delay(180)
    const user = currentUser()
    if (!user) return unauthorized()

    const readAt = new Date().toISOString()
    for (const item of getNotificationRecords(user.id)) {
      item.read_at ??= readAt
    }
    return new HttpResponse(null, { status: 204 })
  }),
]
