import { api } from '../../../shared/api'
import type {
  CreateTripRequest,
  JoinTripRequest,
  Member,
  StatusTrip,
  Trip,
  TripListItem,
  UpdateTripDatesRequest,
} from '../model/types'

type ApiTripListItem = Omit<TripListItem, 'members_preview'> & {
  members: Array<{
    user_id: string
    nickname: string
    avatar_emoji: string | null
  }>
}

export const tripApi = {
  getList: (status?: StatusTrip) =>
  api
    .get<{ items: ApiTripListItem[] }>(status ? `/trips?status=${status}` : '/trips')
    .then(({ items }): TripListItem[] =>
      items.map(({ members, ...trip }) => ({
        ...trip,
        members_preview: members.map((member) => ({
          ...member,
          avatar_emoji: member.avatar_emoji ?? '🦊',
        })),
      })),
    ),
  getById: (tripId: string) => api.get<Trip>(`/trips/${tripId}`),
  getMembers: (tripId: string) => api.get<Member[]>(`/trips/${tripId}/members`),
  create: (data: CreateTripRequest) => api.post<Trip>('/trips', data),
  join: (data: JoinTripRequest) => api.post<Trip>('/trips/join', data),
  updateDates: (tripId: string, data: UpdateTripDatesRequest) =>
    api.patch<Trip>(`/trips/${tripId}`, data),
}
