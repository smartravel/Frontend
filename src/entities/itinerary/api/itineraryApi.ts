import { api } from '../../../shared/api'
import type {
  CreateItineraryRequest,
  ItineraryItem,
  UpdateItineraryRequest,
  ItineraryRatingSummary,
} from '../model/types'

export const itineraryApi = {
  getList: (tripId: string) =>
  api
    .get<{ days: { points: ItineraryItem[] }[] }>(`/trips/${tripId}/points`)
    .then(({ days }) => days.flatMap(({ points }) => points)),
  create: (tripId: string, data: CreateItineraryRequest) =>
    api.post<ItineraryItem>(`/trips/${tripId}/points`, data),
  update: (tripId: string, itemId: string, data: UpdateItineraryRequest) =>
    api.patch<ItineraryItem>(`/trips/${tripId}/points/${itemId}`, data),
  delete: (tripId: string, itemId: string) =>
    api.delete<void>(`/trips/${tripId}/points/${itemId}`),
  getRatingSummaries: (tripId: string) =>
    api.get<ItineraryRatingSummary[]>(`/trips/${tripId}/itinerary/ratings`),
  rate: (tripId: string, itemId: string, rating: number) =>
    api.put<ItineraryRatingSummary>(`/trips/${tripId}/itinerary/${itemId}/rating`, { rating }),
}