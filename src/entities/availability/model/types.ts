export type AvailabilityDay = {
  date: string
  available_user_ids: string[]
  available_count: number
  total_members: number
  is_common: boolean
}

export type AvailabilitySummary = {
  trip_id: string
  my_dates: string[]
  days: AvailabilityDay[]
  responded_user_ids: string[]
  responded_count: number
  total_members: number
}

export type ReplaceAvailabilityRequest = {
  dates: string[]
}
