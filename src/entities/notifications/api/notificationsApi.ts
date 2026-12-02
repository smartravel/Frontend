import { api } from '../../../shared/api'
import type { NotificationListResponse } from '../model/types'

export const notificationsApi = {
  getList: (limit = 50) =>
    api.get<NotificationListResponse>(`/notifications?limit=${limit}`),

  markRead: (notificationId: string) =>
    api.patch<void>(`/notifications/${encodeURIComponent(notificationId)}/read`),

  markAllRead: () => api.patch<void>('/notifications/read-all'),
}
