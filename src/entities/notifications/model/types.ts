export type NotificationType =
  | 'trip_countdown'
  | 'poll_created'
  | 'deadline_reminder'
  | 'expense_created'
  | 'member_joined'
  | string

export type NotificationPayload = Record<string, unknown>

export type NotificationItem = {
  id: string
  trip_id: string | null
  type: NotificationType
  payload: NotificationPayload
  created_at: string
  read_at: string | null
}

export type NotificationListResponse = {
  items: NotificationItem[]
  unread_count: number
}
