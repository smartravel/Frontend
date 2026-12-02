import { delay, http, HttpResponse } from 'msw'
import type { UpdateTripDatesRequest, TripListItem } from '../../entities/trip'
import { API_URL } from '../../shared/config/env'
import { currentUser, db } from './db'
import { notifyTrip } from './handlers'

const url = (path: string) => `${API_URL}${path}`
const unauthorized = () => HttpResponse.json({ detail: 'Не авторизован' }, { status: 401 })

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T12:00:00`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function dateDifference(from: string, to: string) {
  return Math.round(
    (new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) /
      86_400_000,
  )
}

function addDays(isoDate: string, amount: number) {
  const date = new Date(`${isoDate}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function toTripResponse(trip: TripListItem, role: 'organizer' | 'member') {
  const { members_preview: _membersPreview, ...rest } = trip
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(`${trip.start_date}T00:00:00`)
  const daysLeft = Math.round((start.getTime() - today.getTime()) / 86_400_000)
  const details = db.tripDetails[trip.id]

  return {
    ...rest,
    my_role: role,
    destination: details?.destination ?? null,
    days_left: daysLeft,
    invite_token: role === 'organizer' ? details?.invite_token : undefined,
  }
}

export const tripDateHandlers = [
  http.patch(url('/trips/:tripId'), async ({ params, request }) => {
    await delay(240)

    const user = currentUser()
    if (!user) return unauthorized()

    const tripId = String(params.tripId)
    if (tripId === 't-secret') {
      return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
    }

    const trip = db.trips.find((item) => item.id === tripId)
    if (!trip) {
      return HttpResponse.json({ detail: 'Поездка не найдена' }, { status: 404 })
    }

    const member = (db.members[tripId] ?? []).find((item) => item.user_id === user.id)
    if (!member) {
      return HttpResponse.json({ detail: 'Вы не участник этой поездки' }, { status: 403 })
    }
    if (member.role !== 'organizer') {
      return HttpResponse.json(
        { detail: 'Изменять даты поездки может только организатор' },
        { status: 403 },
      )
    }

    const data = (await request.json()) as UpdateTripDatesRequest
    if (!isIsoDate(data.start_date) || !isIsoDate(data.end_date)) {
      return HttpResponse.json({ detail: 'Укажите корректные даты поездки' }, { status: 422 })
    }
    if (data.end_date < data.start_date) {
      return HttpResponse.json(
        { detail: 'Дата окончания не может быть раньше даты начала' },
        { status: 422 },
      )
    }

    const shift = dateDifference(trip.start_date, data.start_date)
    const itinerary = db.itinerary[tripId] ?? []
    const shiftedDates = itinerary.map((item) => ({
      item,
      date: addDays(item.day_date, shift),
    }))

    if (shiftedDates.some(({ date }) => date < data.start_date || date > data.end_date)) {
      return HttpResponse.json(
        {
          detail:
            'Новый период не вмещает весь маршрут. Измените даты пунктов маршрута или увеличьте продолжительность поездки.',
        },
        { status: 422 },
      )
    }

    for (const { item, date } of shiftedDates) {
      item.day_date = date
    }

    trip.start_date = data.start_date
    trip.end_date = data.end_date

    notifyTrip(tripId, {
      type: 'updated',
      entity: 'trip',
      data: { start_date: trip.start_date, end_date: trip.end_date },
    })

    return HttpResponse.json(toTripResponse(trip, member.role))
  }),
]
