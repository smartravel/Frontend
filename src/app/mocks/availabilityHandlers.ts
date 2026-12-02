import { delay, http, HttpResponse } from 'msw'
import type {
  AvailabilityDay,
  AvailabilitySummary,
  ReplaceAvailabilityRequest,
} from '../../entities/availability'
import { API_URL } from '../../shared/config/env'
import { currentUser, db } from './db'
import { availabilityRecords } from './availabilityDb'
import { notifyTrip } from './handlers'

const url = (path: string) => `${API_URL}${path}`
const unauthorized = () => HttpResponse.json({ detail: 'Не авторизован' }, { status: 401 })

function todayIso() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function checkTripAccess(tripId: string, userId: string) {
  if (tripId === 't-secret') {
    return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
  }
  if (!db.trips.some((trip) => trip.id === tripId)) {
    return HttpResponse.json({ detail: 'Поездка не найдена' }, { status: 404 })
  }
  if (!db.members[tripId]?.some((member) => member.user_id === userId)) {
    return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
  }
  return null
}

function buildSummary(tripId: string, userId: string): AvailabilitySummary {
  const members = db.members[tripId] ?? []
  const records = (availabilityRecords[tripId] ??= {})
  const respondedUserIds = members
    .filter((member) => Object.prototype.hasOwnProperty.call(records, member.user_id))
    .map((member) => member.user_id)
  const dateSet = new Set<string>()

  for (const member of members) {
    for (const date of records[member.user_id] ?? []) dateSet.add(date)
  }

  const days: AvailabilityDay[] = [...dateSet]
    .sort()
    .map((date) => {
      const availableUserIds = members
        .filter((member) => (records[member.user_id] ?? []).includes(date))
        .map((member) => member.user_id)

      // «Все» в макете означает всех участников, которые уже ответили.
      // Незаполнивших календарь отдельно показываем под календарём.
      return {
        date,
        available_user_ids: availableUserIds,
        available_count: availableUserIds.length,
        total_members: members.length,
        is_common:
          respondedUserIds.length > 0 && availableUserIds.length === respondedUserIds.length,
      }
    })

  return {
    trip_id: tripId,
    my_dates: [...(records[userId] ?? [])].sort(),
    days,
    responded_user_ids: respondedUserIds,
    responded_count: respondedUserIds.length,
    total_members: members.length,
  }
}

function isValidFutureDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return false
  const [year, month, day] = value.split('-').map(Number)
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() + 1 === month &&
    parsed.getDate() === day &&
    value >= todayIso()
  )
}

export const availabilityHandlers = [
  http.get(url('/trips/:tripId/availability'), async ({ params }) => {
    await delay(250)
    const user = currentUser()
    if (!user) return unauthorized()

    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError

    return HttpResponse.json(buildSummary(tripId, user.id))
  }),

  http.put(url('/trips/:tripId/availability'), async ({ params, request }) => {
    await delay(250)
    const user = currentUser()
    if (!user) return unauthorized()

    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError

    const data = (await request.json()) as ReplaceAvailabilityRequest
    if (!Array.isArray(data.dates)) {
      return HttpResponse.json({ detail: 'Передайте список свободных дат' }, { status: 422 })
    }

    if (new Set(data.dates).size !== data.dates.length) {
      return HttpResponse.json({ detail: 'Даты не должны повторяться' }, { status: 422 })
    }
    if (
      data.dates.some(
        (date) => typeof date !== 'string' || !isValidFutureDate(date),
      )
    ) {
      return HttpResponse.json(
        { detail: 'Выберите корректные даты начиная с сегодняшнего дня' },
        { status: 422 },
      )
    }

    const records = (availabilityRecords[tripId] ??= {})
    records[user.id] = [...data.dates].sort()

    const result = buildSummary(tripId, user.id)
    notifyTrip(tripId, {
      type: 'updated',
      entity: 'availability',
      data: { user_id: user.id },
    })

    return HttpResponse.json(result)
  }),
]
