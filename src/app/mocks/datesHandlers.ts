import { delay, http, HttpResponse } from 'msw'
import type {
  CreateDeadlineRequest,
  SaveAvailabilityRequest,
  TripDeadline,
  UpdateDeadlineRequest,
} from '../../entities/dates'
import { API_URL } from '../../shared/config/env'
import { currentUser, db } from './db'
import {
  buildAvailabilityResponse,
  getDeadlineRecords,
  saveAvailabilityRecords,
} from './datesDb'

const url = (path: string) => `${API_URL}${path}`
const unauthorized = () => HttpResponse.json({ detail: 'Не авторизован' }, { status: 401 })

function getAccess(tripId: string) {
  const user = currentUser()
  if (!user) return unauthorized()

  if (tripId === 't-secret') {
    return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
  }

  const trip = db.trips.find((item) => item.id === tripId)
  if (!trip) return HttpResponse.json({ detail: 'Поездка не найдена' }, { status: 404 })

  const isMember = (db.members[tripId] ?? []).some((member) => member.user_id === user.id)
  if (!isMember) {
    return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
  }

  return { user, trip }
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return false
  const normalized = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return normalized === value
}

function normalizeReminders(value: unknown) {
  if (!Array.isArray(value)) return []
  return [...new Set(value)]
    .filter((item): item is number => Number.isInteger(item) && [1, 2, 3, 5, 7].includes(item))
    .sort((first, second) => second - first)
}

export const datesHandlers = [
  http.get(url('/trips/:tripId/deadlines'), async ({ params }) => {
    await delay(220)
    const access = getAccess(String(params.tripId))
    if (access instanceof Response) return access

    const items = getDeadlineRecords(access.trip.id)
      .slice()
      .sort((first, second) => first.due_date.localeCompare(second.due_date))

    return HttpResponse.json(items)
  }),

  http.post(url('/trips/:tripId/deadlines'), async ({ params, request }) => {
    await delay(260)
    const access = getAccess(String(params.tripId))
    if (access instanceof Response) return access

    const data = (await request.json()) as CreateDeadlineRequest
    const title = typeof data.title === 'string' ? data.title.trim() : ''

    if (!title || title.length > 200 || !isIsoDate(data.due_date)) {
      return HttpResponse.json(
        { detail: 'Укажите название до 200 символов и корректную дату' },
        { status: 422 },
      )
    }

    const deadline: TripDeadline = {
      id: crypto.randomUUID(),
      trip_id: access.trip.id,
      title,
      due_date: data.due_date,
      remind_days_before: normalizeReminders(data.remind_days_before),
      last_reminded_days_before: null,
      created_by: access.user.id,
      created_at: new Date().toISOString(),
    }

    getDeadlineRecords(access.trip.id).push(deadline)
    return HttpResponse.json(deadline, { status: 201 })
  }),

  http.patch(
    url('/trips/:tripId/deadlines/:deadlineId'),
    async ({ params, request }) => {
      await delay(220)
      const access = getAccess(String(params.tripId))
      if (access instanceof Response) return access

      const records = getDeadlineRecords(access.trip.id)
      const deadline = records.find((item) => item.id === String(params.deadlineId))
      if (!deadline) {
        return HttpResponse.json({ detail: 'Важная дата не найдена' }, { status: 404 })
      }

      const data = (await request.json()) as UpdateDeadlineRequest
      if (data.title !== undefined) {
        const title = data.title.trim()
        if (!title || title.length > 200) {
          return HttpResponse.json({ detail: 'Название должно содержать от 1 до 200 символов' }, { status: 422 })
        }
        deadline.title = title
      }
      if (data.due_date !== undefined) {
        if (!isIsoDate(data.due_date)) {
          return HttpResponse.json({ detail: 'Укажите корректную дату' }, { status: 422 })
        }
        deadline.due_date = data.due_date
      }
      if (data.remind_days_before !== undefined) {
        deadline.remind_days_before = normalizeReminders(data.remind_days_before)
        deadline.last_reminded_days_before = null
      }

      return HttpResponse.json(deadline)
    },
  ),

  http.delete(
    url('/trips/:tripId/deadlines/:deadlineId'),
    async ({ params }) => {
      await delay(180)
      const access = getAccess(String(params.tripId))
      if (access instanceof Response) return access

      const records = getDeadlineRecords(access.trip.id)
      const index = records.findIndex((item) => item.id === String(params.deadlineId))
      if (index < 0) {
        return HttpResponse.json({ detail: 'Важная дата не найдена' }, { status: 404 })
      }

      records.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    },
  ),

  http.get(url('/trips/:tripId/availability'), async ({ params, request }) => {
    await delay(180)
    const access = getAccess(String(params.tripId))
    if (access instanceof Response) return access

    const requestedMonth = new URL(request.url).searchParams.get('month')
    const month = requestedMonth ?? access.trip.start_date.slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return HttpResponse.json({ detail: 'Укажите месяц в формате YYYY-MM' }, { status: 422 })
    }

    return HttpResponse.json(buildAvailabilityResponse(access.trip.id, month, access.user.id))
  }),

  http.put(url('/trips/:tripId/availability/me'), async ({ params, request }) => {
    await delay(220)
    const access = getAccess(String(params.tripId))
    if (access instanceof Response) return access

    const data = (await request.json()) as SaveAvailabilityRequest
    if (!data || !/^\d{4}-\d{2}$/.test(data.month) || !Array.isArray(data.dates)) {
      return HttpResponse.json({ detail: 'Некорректные данные доступности' }, { status: 422 })
    }
    if (!data.dates.every(isIsoDate)) {
      return HttpResponse.json({ detail: 'Одна или несколько дат указаны неверно' }, { status: 422 })
    }

    saveAvailabilityRecords(access.trip.id, access.user.id, data.dates)
    return HttpResponse.json(
      buildAvailabilityResponse(access.trip.id, data.month, access.user.id),
    )
  }),
]
