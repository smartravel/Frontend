export type TripDeadline = {
  id: string
  trip_id: string
  title: string
  due_date: string
  remind_days_before: number[]
  last_reminded_days_before: number | null
  created_by: string
  created_at: string
}

export type CreateDeadlineRequest = {
  title: string
  due_date: string
  remind_days_before: number[]
}

export type UpdateDeadlineRequest = Partial<CreateDeadlineRequest>

export type AvailabilityDay = {
  date: string
  available_count: number
  available_user_ids: string[]
  is_current_user_available: boolean
}

export type AvailabilityCalendarResponse = {
  month: string
  members_count: number
  responded_count: number
  pending_members: Array<{
    user_id: string
    nickname: string
    avatar_emoji: string
  }>
  my_dates: string[]
  days: AvailabilityDay[]
}

export type SaveAvailabilityRequest = {
  month: string
  dates: string[]
}
