import { api } from '../../../shared/api'
import type {
  AvailabilityCalendarResponse,
  CreateDeadlineRequest,
  SaveAvailabilityRequest,
  TripDeadline,
  UpdateDeadlineRequest,
} from '../model/types'

export const datesApi = {
  getDeadlines: (tripId: string) =>
    api.get<TripDeadline[]>(`/trips/${encodeURIComponent(tripId)}/deadlines`),

  createDeadline: (tripId: string, data: CreateDeadlineRequest) =>
    api.post<TripDeadline>(`/trips/${encodeURIComponent(tripId)}/deadlines`, data),

  updateDeadline: (tripId: string, deadlineId: string, data: UpdateDeadlineRequest) =>
    api.patch<TripDeadline>(
      `/trips/${encodeURIComponent(tripId)}/deadlines/${encodeURIComponent(deadlineId)}`,
      data,
    ),

  deleteDeadline: (tripId: string, deadlineId: string) =>
    api.delete<void>(
      `/trips/${encodeURIComponent(tripId)}/deadlines/${encodeURIComponent(deadlineId)}`,
    ),

  getAvailability: (tripId: string, month: string) =>
    api.get<AvailabilityCalendarResponse>(
      `/trips/${encodeURIComponent(tripId)}/availability?month=${encodeURIComponent(month)}`,
    ),

  saveAvailability: (tripId: string, data: SaveAvailabilityRequest) =>
    api.put<AvailabilityCalendarResponse>(
      `/trips/${encodeURIComponent(tripId)}/availability/me`,
      data,
    ),
}
