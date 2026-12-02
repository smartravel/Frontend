import type { NotificationItem } from '../../entities/notifications'
import { daysUntil } from '../../shared/lib/date'
import { db } from './db'
import { getDeadlineRecords } from './datesDb'

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString()

const addDays = (amount: number) => {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + amount)
  return date.toISOString().slice(0, 10)
}

export const notificationRecords: Record<string, NotificationItem[]> = {
  'u-1': [
    {
      id: 'notification-poll-created',
      trip_id: 't-1',
      type: 'poll_created',
      payload: {
        actor_name: 'Женя',
        actor_avatar: '🐼',
        actor_action: 'создал опрос',
        poll_title: 'Куда едем в субботу?',
      },
      created_at: minutesAgo(120),
      read_at: null,
    },
    {
      id: 'notification-expense-created',
      trip_id: 't-1',
      type: 'expense_created',
      payload: {
        actor_name: 'Оля',
        actor_avatar: '🐳',
        actor_action: 'добавила трату',
        expense_title: 'Билеты на поезд',
        amount: 12400,
        currency: '₽',
      },
      created_at: minutesAgo(24 * 60),
      read_at: minutesAgo(24 * 60),
    },
    {
      id: 'notification-member-joined',
      trip_id: 't-2',
      type: 'member_joined',
      payload: {
        actor_name: 'Аня',
        actor_avatar: '🐧',
        actor_action: 'присоединилась к поездке',
        trip_title: 'Байкал зимой',
      },
      created_at: minutesAgo(48 * 60),
      read_at: minutesAgo(48 * 60),
    },
  ],
}

const sentReminderKeys = new Set<string>()

export function getNotificationRecords(userId: string) {
  return (notificationRecords[userId] ??= [])
}

function scheduleNotificationsForUser(userId: string) {
  const records = getNotificationRecords(userId)
  const memberTrips = db.trips.filter((trip) =>
    (db.members[trip.id] ?? []).some((member) => member.user_id === userId),
  )

  for (const trip of memberTrips) {
    const tripDaysLeft = daysUntil(trip.start_date)
    if ([7, 3, 1].includes(tripDaysLeft)) {
      const key = `${userId}:trip:${trip.id}:${tripDaysLeft}`
      if (!sentReminderKeys.has(key)) {
        sentReminderKeys.add(key)
        records.push({
          id: `trip-countdown-${trip.id}-${tripDaysLeft}`,
          trip_id: trip.id,
          type: 'trip_countdown',
          payload: {
            trip_title: trip.title,
            trip_start_date: trip.start_date,
            days_left: tripDaysLeft,
          },
          created_at: new Date().toISOString(),
          read_at: null,
        })
      }
    }

    for (const deadline of getDeadlineRecords(trip.id)) {
      const daysLeft = daysUntil(deadline.due_date)
      if (!deadline.remind_days_before.includes(daysLeft)) continue

      const key = `${userId}:deadline:${deadline.id}:${daysLeft}`
      if (sentReminderKeys.has(key)) continue
      sentReminderKeys.add(key)

      records.push({
        id: `deadline-reminder-${deadline.id}-${daysLeft}-${userId}`,
        trip_id: trip.id,
        type: 'deadline_reminder',
        payload: {
          title: deadline.title,
          due_date: deadline.due_date,
          days_left: daysLeft,
        },
        created_at: new Date().toISOString(),
        read_at: null,
      })
    }
  }
}

export function getNotificationItems(userId: string) {
  scheduleNotificationsForUser(userId)

  return getNotificationRecords(userId)
    .map((item) => {
      const payload = { ...item.payload }

      if (item.type === 'trip_countdown' && typeof payload.trip_start_date === 'string') {
        payload.days_left = daysUntil(payload.trip_start_date)
      }

      if (item.type === 'deadline_reminder' && typeof payload.due_date === 'string') {
        payload.days_left = daysUntil(payload.due_date)
      }

      return { ...item, payload }
    })
    .sort((first, second) => second.created_at.localeCompare(first.created_at))
}

export function createDemoDeadlineDate() {
  return addDays(2)
}
