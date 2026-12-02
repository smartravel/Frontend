import type { TripDeadline } from '../../entities/dates'
import { db } from './db'

const nowIso = () => new Date().toISOString()

function toIsoDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(isoDate: string, amount: number) {
  const date = new Date(`${isoDate}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return toIsoDate(date)
}

const baikal = db.trips.find((trip) => trip.id === 't-2')
const kazan = db.trips.find((trip) => trip.id === 't-1')
const createdAt = nowIso()

export const deadlineRecords: Record<string, TripDeadline[]> = {
  't-1': [
    {
      id: 'deadline-kazan-1',
      trip_id: 't-1',
      title: 'Внести деньги за квартиру',
      due_date: '2026-10-25',
      remind_days_before: [2, 1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
    {
      id: 'deadline-kazan-2',
      trip_id: 't-1',
      title: 'Купить билеты на метеор в Свияжск',
      due_date: '2026-10-30',
      remind_days_before: [5, 2, 1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
    {
      id: 'deadline-kazan-3',
      trip_id: 't-1',
      title: 'Собрать вещи',
      due_date: '2026-11-06',
      remind_days_before: [1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
  ],
  't-2': [
    {
      id: 'deadline-baikal-1',
      trip_id: 't-2',
      title: 'Внести предоплату за жильё',
      due_date: addDays(toIsoDate(new Date()), 2),
      remind_days_before: [2, 1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
    {
      id: 'deadline-baikal-2',
      trip_id: 't-2',
      title: 'Купить билеты на поезд',
      due_date: addDays(toIsoDate(new Date()), 14),
      remind_days_before: [7, 2, 1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
    {
      id: 'deadline-baikal-3',
      trip_id: 't-2',
      title: 'Собрать вещи',
      due_date: baikal ? addDays(baikal.start_date, -2) : '2027-02-12',
      remind_days_before: [1],
      last_reminded_days_before: null,
      created_by: 'u-1',
      created_at: createdAt,
    },
  ],
}

const kazanStart = kazan?.start_date ?? '2026-11-21'
const baikalStart = baikal?.start_date ?? '2027-02-14'

export const availabilityRecords: Record<string, Record<string, string[]>> = {
  't-1': {
    'u-1': [addDays(kazanStart, 0), addDays(kazanStart, 1)],
    'u-2': [addDays(kazanStart, 0), addDays(kazanStart, 1), addDays(kazanStart, 2)],
    'u-3': [addDays(kazanStart, 0), addDays(kazanStart, 2)],
    'u-4': [addDays(kazanStart, 0), addDays(kazanStart, 1)],
  },
  't-2': {
    'u-1': [
      addDays(baikalStart, 0),
      addDays(baikalStart, 1),
      addDays(baikalStart, 2),
      addDays(baikalStart, 4),
    ],
    'u-5': [
      addDays(baikalStart, 0),
      addDays(baikalStart, 1),
      addDays(baikalStart, 3),
      addDays(baikalStart, 4),
    ],
  },
}

export const availabilitySubmitted: Record<string, string[]> = {
  't-1': ['u-1', 'u-2', 'u-3', 'u-4'],
  't-2': ['u-1', 'u-5'],
}

export function getDeadlineRecords(tripId: string) {
  return (deadlineRecords[tripId] ??= [])
}

export function getAvailabilityRecords(tripId: string) {
  return (availabilityRecords[tripId] ??= {})
}

export function saveAvailabilityRecords(tripId: string, userId: string, dates: string[]) {
  const records = getAvailabilityRecords(tripId)
  records[userId] = [...new Set(dates)].sort()
  const submitted = (availabilitySubmitted[tripId] ??= [])
  if (!submitted.includes(userId)) submitted.push(userId)
}

export function buildAvailabilityResponse(tripId: string, month: string, userId: string) {
  const members = db.members[tripId] ?? []
  const records = getAvailabilityRecords(tripId)
  const submitted = availabilitySubmitted[tripId] ?? []
  const counts = new Map<string, string[]>()

  for (const [memberId, dates] of Object.entries(records)) {
    for (const date of dates) {
      if (!date.startsWith(`${month}-`)) continue
      const users = counts.get(date) ?? []
      users.push(memberId)
      counts.set(date, users)
    }
  }

  return {
    month,
    members_count: members.length,
    responded_count: submitted.length,
    pending_members: members
      .filter((member) => !submitted.includes(member.user_id))
      .map(({ user_id, nickname, avatar_emoji }) => ({ user_id, nickname, avatar_emoji })),
    my_dates: records[userId] ?? [],
    days: [...counts.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([date, userIds]) => ({
        date,
        available_count: userIds.length,
        available_user_ids: userIds,
        is_current_user_available: userIds.includes(userId),
      })),
  }
}
