import { api } from '../../../shared/api'
import type {
  AvailabilitySummary,
  ReplaceAvailabilityRequest,
} from '../model/types'

export const availabilityApi = {
  getSummary: (tripId: string) =>
    api.get<AvailabilitySummary>(`/trips/${tripId}/availability`),
  replaceDates: (tripId: string, data: ReplaceAvailabilityRequest) =>
    api.put<AvailabilitySummary>(`/trips/${tripId}/availability`, data),
}
