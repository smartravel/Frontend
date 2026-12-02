import { delay, http, HttpResponse } from 'msw'
import type { CreateExpenseRequest, Expense, UpdateExpenseRequest } from '../../entities/expenses'
import { API_URL } from '../../shared/config/env'
import { currentUser, db } from './db'
import { expenseRecords } from './expenseDb'

const url = (path: string) => `${API_URL}${path}`
const unauthorized = () => HttpResponse.json({ detail: 'Не авторизован' }, { status: 401 })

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

function validateExpense(data: CreateExpenseRequest, tripId: string) {
  const members = db.members[tripId] ?? []
  const title = data.title?.trim()
  const amountCents = Math.round(Number(data.amount) * 100)
  const spentAt = data.spent_at
  const shares = Array.isArray(data.shares) ? data.shares : []
  const shareTotal = shares.reduce(
    (sum, share) => sum + Math.round(Number(share.share_amount) * 100),
    0,
  )

  if (!title || title.length > 200) return 'Название траты должно содержать от 1 до 200 символов'
  if (!Number.isFinite(amountCents) || amountCents <= 0) return 'Сумма должна быть больше нуля'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentAt)) return 'Укажите корректную дату траты'
  if (!members.some((member) => member.user_id === data.paid_by))
    return 'Плательщик не является участником поездки'
  if (!shares.length) return 'Выберите участников, между которыми делится трата'
  if (new Set(shares.map((share) => share.user_id)).size !== shares.length)
    return 'Участники не должны повторяться'
  if (shares.some((share) => !members.some((member) => member.user_id === share.user_id))) {
    return 'Все участники распределения должны состоять в поездке'
  }
  if (
    shares.some(
      (share) => !Number.isFinite(Number(share.share_amount)) || Number(share.share_amount) < 0,
    )
  ) {
    return 'Суммы долей должны быть неотрицательными числами'
  }
  if (shareTotal !== amountCents) return 'Сумма долей должна совпадать с суммой траты'
  return null
}

export const expenseHandlers = [
  http.get(url('/trips/:tripId/expenses'), async ({ params }) => {
    await delay(250)
    const user = currentUser()
    if (!user) return unauthorized()
    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError
    return HttpResponse.json(expenseRecords[tripId] ?? [])
  }),

  http.post(url('/trips/:tripId/expenses'), async ({ params, request }) => {
    await delay(300)
    const user = currentUser()
    if (!user) return unauthorized()
    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError

    const data = (await request.json()) as CreateExpenseRequest
    const validationError = validateExpense(data, tripId)
    if (validationError) return HttpResponse.json({ detail: validationError }, { status: 422 })

    const now = new Date().toISOString()
    const expense: Expense = {
      id: crypto.randomUUID(),
      trip_id: tripId,
      title: data.title.trim(),
      amount: Math.round(data.amount * 100) / 100,
      paid_by: data.paid_by,
      spent_at: data.spent_at,
      created_by: user.id,
      created_at: now,
      updated_at: now,
      shares: data.shares.map((share) => ({
        user_id: share.user_id,
        share_amount: Math.round(share.share_amount * 100) / 100,
      })),
    }
    const expenses = (expenseRecords[tripId] ??= [])
    expenses.unshift(expense)
    return HttpResponse.json(expense, { status: 201 })
  }),

  http.patch(url('/trips/:tripId/expenses/:expenseId'), async ({ params, request }) => {
    await delay(250)
    const user = currentUser()
    if (!user) return unauthorized()
    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError

    const expenses = expenseRecords[tripId] ?? []
    const expense = expenses.find((entry) => entry.id === String(params.expenseId))
    if (!expense) return HttpResponse.json({ detail: 'Трата не найдена' }, { status: 404 })

    const data = (await request.json()) as UpdateExpenseRequest
    const nextData: CreateExpenseRequest = {
      title: data.title ?? expense.title,
      amount: data.amount ?? Number(expense.amount),
      paid_by: data.paid_by ?? expense.paid_by,
      spent_at: data.spent_at ?? expense.spent_at,
      shares:
        data.shares ??
        expense.shares.map((share) => ({
          user_id: share.user_id,
          share_amount: Number(share.share_amount),
        })),
    }
    const validationError = validateExpense(nextData, tripId)
    if (validationError) return HttpResponse.json({ detail: validationError }, { status: 422 })

    Object.assign(expense, {
      title: nextData.title.trim(),
      amount: Math.round(nextData.amount * 100) / 100,
      paid_by: nextData.paid_by,
      spent_at: nextData.spent_at,
      shares: nextData.shares.map((share) => ({
        user_id: share.user_id,
        share_amount: Math.round(share.share_amount * 100) / 100,
      })),
      updated_at: new Date().toISOString(),
    })
    return HttpResponse.json(expense)
  }),

  http.delete(url('/trips/:tripId/expenses/:expenseId'), async ({ params }) => {
    await delay(250)
    const user = currentUser()
    if (!user) return unauthorized()
    const tripId = String(params.tripId)
    const accessError = checkTripAccess(tripId, user.id)
    if (accessError) return accessError

    const expenses = expenseRecords[tripId] ?? []
    const index = expenses.findIndex((entry) => entry.id === String(params.expenseId))
    if (index < 0) return HttpResponse.json({ detail: 'Трата не найдена' }, { status: 404 })
    expenses.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
