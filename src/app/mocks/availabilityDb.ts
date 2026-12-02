function dateOffset(offset: number, baseDate = new Date()) {
  const date = new Date(baseDate)
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function tripDateOffset(startDate: string, offset: number) {
  return dateOffset(offset, new Date(`${startDate}T12:00:00`))
}

/**
 * Демонстрационные свободные даты.
 * В t-1 четыре из пяти участников уже заполнили календарь —
 * это позволяет показать состояние «ещё не все ответили» из макета.
 * В t-2 даты расположены рядом с датой начала поездки, чтобы они были
 * видны сразу после открытия календаря.
 */
export const availabilityRecords: Record<string, Record<string, string[]>> = {
  't-1': {
    'u-1': [dateOffset(5), dateOffset(6), dateOffset(9), dateOffset(12)],
    'u-2': [dateOffset(5), dateOffset(6), dateOffset(8), dateOffset(12)],
    'u-3': [dateOffset(5), dateOffset(7), dateOffset(9), dateOffset(12)],
    'u-4': [dateOffset(5), dateOffset(6), dateOffset(9), dateOffset(12)],
  },
  't-2': {
    'u-5': [
      tripDateOffset('2027-02-14', -4),
      tripDateOffset('2027-02-14', -2),
      tripDateOffset('2027-02-14', 2),
    ],
    'u-1': [
      tripDateOffset('2027-02-14', -4),
      tripDateOffset('2027-02-14', -1),
      tripDateOffset('2027-02-14', 2),
    ],
  },
}
