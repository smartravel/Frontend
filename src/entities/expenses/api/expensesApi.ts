import { api } from '../../../shared/api'
import type { CreateExpenseRequest, Expense, UpdateExpenseRequest } from '../model/types'

export const expensesApi = {
  getList: (tripId: string) => api.get<Expense[]>(`/trips/${tripId}/expenses`),
  create: (tripId: string, data: CreateExpenseRequest) =>
    api.post<Expense>(`/trips/${tripId}/expenses`, data),
  update: (tripId: string, expenseId: string, data: UpdateExpenseRequest) =>
    api.patch<Expense>(`/trips/${tripId}/expenses/${expenseId}`, data),
  delete: (tripId: string, expenseId: string) =>
    api.delete<void>(`/trips/${tripId}/expenses/${expenseId}`),
}
