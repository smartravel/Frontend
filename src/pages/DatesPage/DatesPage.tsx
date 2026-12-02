import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import ArrowBackIosNewRoundedIcon from '@mui/icons-material/ArrowBackIosNewRounded'
import ArrowForwardIosRoundedIcon from '@mui/icons-material/ArrowForwardIosRounded'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined'
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTripContext } from '../../entities/trip'
import { useSession } from '../../entities/user'
import { datesApi, type AvailabilityCalendarResponse, type AvailabilityDay, type TripDeadline } from '../../entities/dates'
import { ApiError } from '../../shared/api'
import { daysUntil, pluralize } from '../../shared/lib/date'

const REMINDER_OPTIONS = [7, 5, 3, 2, 1]

function toIsoDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function startOfMonth(isoDate: string) {
  const date = new Date(`${isoDate}T12:00:00`)
  return new Date(date.getFullYear(), date.getMonth(), 1, 12)
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function getCalendarCells(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1, 12)
  const offset = (firstDay.getDay() + 6) % 7
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const total = Math.ceil((offset + dayCount) / 7) * 7

  return Array.from({ length: total }, (_, index) => {
    const day = index - offset + 1
    if (day < 1 || day > dayCount) return null
    return toIsoDate(new Date(month.getFullYear(), month.getMonth(), day, 12))
  })
}

function formatMonth(month: Date) {
  const value = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(month)
  return value.charAt(0).toLocaleUpperCase('ru-RU') + value.slice(1)
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
    .format(new Date(`${value}T12:00:00`))
    .replace(/\./g, '')
}

function formatDayNumber(value: string) {
  return new Date(`${value}T12:00:00`).getDate()
}

function formatMonthShort(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { month: 'short' })
    .format(new Date(`${value}T12:00:00`))
    .replace(/\./g, '')
}

function formatDaysLeft(days: number) {
  if (days < 0) {
    const overdue = Math.abs(days)
    return `Просрочено на ${overdue} ${pluralize(overdue, ['день', 'дня', 'дней'])}`
  }
  if (days === 0) return 'сегодня'
  if (days === 1) return 'завтра'
  return `через ${days} ${pluralize(days, ['день', 'дня', 'дней'])}`
}

function formatReminderLabel(days: number[]) {
  if (days.length === 0) return 'без напоминаний'
  const sorted = [...days].sort((first, second) => second - first)
  const labels = sorted.map((value) => `${value} ${pluralize(value, ['день', 'дня', 'дней'])}`)
  if (labels.length === 1) return `напомним за ${labels[0]}`
  return `напомним за ${labels.slice(0, -1).join(', ')} и ${labels.at(-1)}`
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message
  return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
}

export function DatesPage() {
  const { trip } = useTripContext()
  const currentUserId = useSession((state) => state.user?.id)
  const [month, setMonth] = useState(() => startOfMonth(trip.start_date))
  const monthId = monthKey(month)
  const [deadlines, setDeadlines] = useState<TripDeadline[]>([])
  const [availability, setAvailability] = useState<AvailabilityCalendarResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingAvailability, setSavingAvailability] = useState(false)
  const [savingDeadline, setSavingDeadline] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState(trip.start_date)
  const [reminders, setReminders] = useState<number[]>([2, 1])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TripDeadline | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [deadlineItems, availabilityData] = await Promise.all([
        datesApi.getDeadlines(trip.id),
        datesApi.getAvailability(trip.id, monthId),
      ])
      setDeadlines(deadlineItems)
      setAvailability(availabilityData)
    } catch (loadError) {
      setError(getErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [trip.id, monthId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    setMonth(startOfMonth(trip.start_date))
    setTitle('')
    setDueDate(trip.start_date)
    setReminders([2, 1])
    setEditingId(null)
  }, [trip.id, trip.start_date])

  const calendarCells = useMemo(() => getCalendarCells(month), [month])
  const availabilityByDate = useMemo(() => {
    const result = new Map<string, AvailabilityDay>()
    for (const day of availability?.days ?? []) result.set(day.date, day)
    return result
  }, [availability])
  const allAvailableDates = useMemo(
    () =>
      (availability?.days ?? [])
        .filter((day) => Boolean(availability && availability.members_count > 0 && day.available_count === availability.members_count))
        .map((day) => day.date),
    [availability],
  )

  function resetForm() {
    setTitle('')
    setDueDate(trip.start_date)
    setReminders([2, 1])
    setEditingId(null)
  }

  function handleNewDeadline() {
    resetForm()
  }

  function handleEditDeadline(deadline: TripDeadline) {
    setEditingId(deadline.id)
    setTitle(deadline.title)
    setDueDate(deadline.due_date)
    setReminders([...deadline.remind_days_before])
  }

  function toggleReminder(value: number) {
    setReminders((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value].sort((first, second) => second - first),
    )
  }

  async function handleSaveDeadline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || !dueDate) {
      setError('Укажите название и дату важного дела')
      return
    }

    setSavingDeadline(true)
    setError('')
    try {
      const data = {
        title: title.trim(),
        due_date: dueDate,
        remind_days_before: reminders,
      }

      if (editingId) {
        await datesApi.updateDeadline(trip.id, editingId, data)
      } else {
        await datesApi.createDeadline(trip.id, data)
      }

      const updated = await datesApi.getDeadlines(trip.id)
      setDeadlines(updated)
      resetForm()
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setSavingDeadline(false)
    }
  }

  async function handleDeleteDeadline() {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    try {
      await datesApi.deleteDeadline(trip.id, deleteTarget.id)
      setDeadlines((current) => current.filter((item) => item.id !== deleteTarget.id))
      if (editingId === deleteTarget.id) resetForm()
      setDeleteTarget(null)
    } catch (deleteError) {
      setError(getErrorMessage(deleteError))
    } finally {
      setDeleting(false)
    }
  }

  async function handleToggleAvailability(date: string) {
    if (!availability || !currentUserId || daysUntil(date) < 0) return

    const nextDates = new Set(availability.my_dates)
    if (nextDates.has(date)) nextDates.delete(date)
    else nextDates.add(date)

    setSavingAvailability(true)
    setError('')
    try {
      const result = await datesApi.saveAvailability(trip.id, {
        month: monthId,
        dates: [...nextDates].sort(),
      })
      setAvailability(result)
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setSavingAvailability(false)
    }
  }

  function changeMonth(amount: number) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1, 12))
  }

  const membersCount = availability?.members_count ?? trip.members_count
  const respondedCount = availability?.responded_count ?? 0

  return (
    <Stack spacing={3}>
      {error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void loadData()}>
              Повторить
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.55fr) minmax(320px, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Paper
          component="section"
          variant="outlined"
          aria-labelledby="availability-heading"
          sx={{ p: { xs: 2, md: 3 }, borderRadius: '20px', minWidth: 0 }}
        >
          <Stack spacing={2.25}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'flex-start' }, gap: 2 }}
            >
              <Box>
                <Typography id="availability-heading" component="h2" variant="h2">
                  Подбор дат
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: 14 }}>
                  Отметьте дни, когда вы свободны. Даты отметили {respondedCount} из {membersCount}
                </Typography>
              </Box>

              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', alignSelf: { xs: 'flex-end', sm: 'auto' } }}>
                <IconButton
                  aria-label="Предыдущий месяц"
                  onClick={() => changeMonth(-1)}
                  sx={{ width: 42, height: 42, border: 1, borderColor: 'divider', borderRadius: '12px' }}
                >
                  <ArrowBackIosNewRoundedIcon sx={{ fontSize: 16 }} />
                </IconButton>
                <Typography sx={{ minWidth: 132, textAlign: 'center', fontWeight: 700 }}>
                  {formatMonth(month)}
                </Typography>
                <IconButton
                  aria-label="Следующий месяц"
                  onClick={() => changeMonth(1)}
                  sx={{ width: 42, height: 42, border: 1, borderColor: 'divider', borderRadius: '12px' }}
                >
                  <ArrowForwardIosRoundedIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Stack>
            </Stack>

            {loading ? (
              <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={28} aria-label="Загрузка календаря" />
              </Box>
            ) : (
              <>
                <Box
                  role="grid"
                  aria-label={formatMonth(month)}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                    gap: { xs: 0.5, sm: 0.75 },
                  }}
                >
                  {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => (
                    <Typography
                      key={day}
                      role="columnheader"
                      sx={{ textAlign: 'center', py: 0.5, fontSize: 12, fontWeight: 700, color: 'text.secondary' }}
                    >
                      {day}
                    </Typography>
                  ))}

                  {calendarCells.map((date, index) => {
                    if (!date) return <Box key={`empty-${index}`} sx={{ minHeight: { xs: 48, sm: 60 } }} />

                    const summary = availabilityByDate.get(date)
                    const count = summary?.available_count ?? 0
                    const isMine = summary?.is_current_user_available ?? false
                    const allFree = membersCount > 0 && count === membersCount
                    const isPast = daysUntil(date) < 0

                    return (
                      <ButtonBase
                        key={date}
                        role="gridcell"
                        aria-pressed={isMine}
                        aria-label={`${formatShortDate(date)}: свободны ${count} из ${membersCount}${isMine ? ', вы свободны' : ''}`}
                        disabled={savingAvailability || isPast || !currentUserId}
                        onClick={() => void handleToggleAvailability(date)}
                        sx={{
                          minWidth: 0,
                          minHeight: { xs: 48, sm: 60 },
                          p: 0.5,
                          borderRadius: '12px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                          gap: 0.35,
                          bgcolor: allFree ? '#0E7C86' : isMine ? '#DDF1F2' : '#F4F7FA',
                          color: allFree ? '#FFFFFF' : isPast ? '#A3ACB9' : '#1B2433',
                          opacity: isPast ? 0.62 : 1,
                          border: isMine && !allFree ? '1px solid #0E7C86' : '1px solid transparent',
                          '&:hover': { bgcolor: allFree ? '#0A6971' : isMine ? '#C9E8E9' : '#EAF0F5' },
                          '&.Mui-disabled': { color: allFree ? '#FFFFFF' : '#A3ACB9' },
                        }}
                      >
                        <Typography sx={{ fontSize: 14, lineHeight: 1.1, fontWeight: isMine || allFree ? 700 : 500 }}>
                          {formatDayNumber(date)}
                        </Typography>
                        {count > 0 && (
                          <Typography sx={{ fontSize: 10, lineHeight: 1.1, fontWeight: 700 }}>
                            {allFree ? 'все' : `${count} из ${membersCount}`}
                          </Typography>
                        )}
                      </ButtonBase>
                    )
                  })}
                </Box>

                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Box sx={{ width: 12, height: 12, borderRadius: '4px', bgcolor: '#0E7C86' }} />
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Свободны все</Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Box sx={{ width: 12, height: 12, borderRadius: '4px', bgcolor: '#DDF1F2', border: '1px solid #0E7C86' }} />
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Вы свободны</Typography>
                  </Stack>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                    «2 из 5» — сколько участников свободны
                  </Typography>
                </Stack>

                <Box sx={{ pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#0A4F56', mb: 1 }}>
                    Подходят всем:
                  </Typography>
                  {allAvailableDates.length > 0 ? (
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                      {allAvailableDates.map((date) => (
                        <Chip
                          key={date}
                          label={formatShortDate(date)}
                          size="small"
                          sx={{ bgcolor: '#0E7C86', color: '#FFFFFF', fontWeight: 700 }}
                        />
                      ))}
                    </Stack>
                  ) : (
                    <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                      Пока нет дат, когда свободны все участники
                    </Typography>
                  )}
                </Box>

                {availability?.pending_members.length ? (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {availability.pending_members
                      .map((member) => `${member.avatar_emoji} ${member.nickname} ещё не отметили даты`)
                      .join(' · ')}
                  </Typography>
                ) : (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    Все участники отметили даты
                  </Typography>
                )}

                {savingAvailability && (
                  <Typography role="status" sx={{ fontSize: 12, color: 'text.secondary' }}>
                    Сохраняем ваши даты…
                  </Typography>
                )}
              </>
            )}
          </Stack>
        </Paper>

        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <Paper
            component="section"
            variant="outlined"
            aria-labelledby="deadlines-heading"
            sx={{ p: { xs: 2, md: 2.75 }, borderRadius: '20px' }}
          >
            <Stack spacing={1.75}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <Typography id="deadlines-heading" component="h2" variant="h2">
                  Важные даты
                </Typography>
                <Tooltip title="Добавить важную дату">
                  <IconButton
                    aria-label="Добавить важную дату"
                    onClick={handleNewDeadline}
                    sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#DDF1F2', color: '#0A5E66' }}
                  >
                    <AddOutlinedIcon />
                  </IconButton>
                </Tooltip>
              </Stack>

              {loading ? (
                <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                  <CircularProgress size={24} aria-label="Загрузка важных дат" />
                </Box>
              ) : deadlines.length === 0 ? (
                <Box sx={{ py: 2 }}>
                  <Typography sx={{ fontWeight: 700 }}>Пока нет важных дат</Typography>
                  <Typography sx={{ mt: 0.5, fontSize: 13, color: 'text.secondary' }}>
                    Добавьте первое дело, чтобы не забыть о подготовке к поездке
                  </Typography>
                </Box>
              ) : (
                deadlines.map((deadline) => {
                  const left = daysUntil(deadline.due_date)
                  const overdue = left < 0
                  const urgent = left >= 0 && left <= 2

                  return (
                    <Box
                      key={deadline.id}
                      sx={{
                        display: 'flex',
                        gap: 1.5,
                        p: 1.5,
                        borderRadius: '16px',
                        bgcolor: overdue || urgent ? '#FDEBDB' : '#FFFFFF',
                        border: overdue || urgent ? '1px solid transparent' : '1px solid #E3E8EF',
                      }}
                    >
                      <Box
                        sx={{
                          width: 52,
                          flex: '0 0 52px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: '12px',
                          bgcolor: '#FFFFFF',
                          py: 0.75,
                        }}
                      >
                        <Typography sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1 }}>
                          {formatDayNumber(deadline.due_date)}
                        </Typography>
                        <Typography sx={{ mt: 0.5, fontSize: 12, fontWeight: 600, color: overdue || urgent ? '#8A4A12' : 'text.secondary' }}>
                          {formatMonthShort(deadline.due_date)}
                        </Typography>
                      </Box>

                      <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 0.6 }}>
                        <Typography sx={{ fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>
                          {deadline.title}
                        </Typography>
                        <Typography sx={{ fontSize: 13, fontWeight: overdue || urgent ? 700 : 600, color: overdue || urgent ? '#8A4A12' : 'text.secondary' }}>
                          {formatDaysLeft(left)}
                        </Typography>
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                          <NotificationsActiveOutlinedIcon sx={{ fontSize: 14 }} />
                          <Typography sx={{ fontSize: 11.5 }}>
                            {formatReminderLabel(deadline.remind_days_before)}
                          </Typography>
                        </Stack>
                      </Box>

                      <Stack direction="row" spacing={0} sx={{ alignSelf: 'flex-start' }}>
                        <Tooltip title="Редактировать">
                          <IconButton
                            size="small"
                            aria-label={`Редактировать: ${deadline.title}`}
                            onClick={() => handleEditDeadline(deadline)}
                          >
                            <EditOutlinedIcon sx={{ fontSize: 17 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Удалить">
                          <IconButton
                            size="small"
                            aria-label={`Удалить: ${deadline.title}`}
                            onClick={() => setDeleteTarget(deadline)}
                          >
                            <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Box>
                  )
                })
              )}
            </Stack>
          </Paper>

          <Paper
            component="form"
            variant="outlined"
            onSubmit={(event) => void handleSaveDeadline(event)}
            aria-labelledby="deadline-form-heading"
            sx={{ p: { xs: 2, md: 2.75 }, borderRadius: '20px' }}
          >
            <Stack spacing={1.75}>
              <Typography id="deadline-form-heading" component="h3" sx={{ fontSize: 16, fontWeight: 700 }}>
                {editingId ? 'Редактировать важную дату' : 'Новая важная дата'}
              </Typography>

              <Box>
                <Typography component="label" htmlFor="deadline-title" sx={{ display: 'block', mb: 0.75, fontSize: 13, fontWeight: 700 }}>
                  Что нужно сделать
                </Typography>
                <TextField
                  id="deadline-title"
                  fullWidth
                  size="small"
                  placeholder="Например, купить билеты"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  inputProps={{ maxLength: 200 }}
                />
              </Box>

              <Box>
                <Typography component="label" htmlFor="deadline-date" sx={{ display: 'block', mb: 0.75, fontSize: 13, fontWeight: 700 }}>
                  Дата
                </Typography>
                <TextField
                  id="deadline-date"
                  fullWidth
                  size="small"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </Box>

              <Box>
                <Typography sx={{ mb: 0.9, fontSize: 13, fontWeight: 700 }}>
                  Напомнить за
                </Typography>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                  {REMINDER_OPTIONS.map((value) => {
                    const selected = reminders.includes(value)
                    return (
                      <Chip
                        key={value}
                        clickable
                        label={`${value} ${pluralize(value, ['день', 'дня', 'дней'])}`}
                        color={selected ? 'primary' : 'default'}
                        variant={selected ? 'filled' : 'outlined'}
                        onClick={() => toggleReminder(value)}
                        aria-pressed={selected}
                        sx={{
                          fontWeight: 600,
                          ...(selected
                            ? { bgcolor: '#0E7C86', color: '#FFFFFF', '&:hover': { bgcolor: '#0A6971' } }
                            : { borderColor: '#C9D3DF', color: '#3D4757' }),
                        }}
                      />
                    )
                  })}
                </Stack>
              </Box>

              <Stack direction="row" spacing={1}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={savingDeadline || !title.trim() || !dueDate}
                  sx={{ minHeight: 42, flex: 1 }}
                >
                  {savingDeadline ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить'}
                </Button>
                {editingId && (
                  <Button type="button" color="inherit" onClick={resetForm} sx={{ minHeight: 42 }}>
                    Отмена
                  </Button>
                )}
              </Stack>
            </Stack>
          </Paper>
        </Stack>
      </Box>

      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)}>
        <DialogTitle>Удалить важную дату?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {deleteTarget ? `«${deleteTarget.title}» будет удалена из списка напоминаний.` : ''}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Отмена
          </Button>
          <Button color="error" onClick={() => void handleDeleteDeadline()} disabled={deleting}>
            {deleting ? 'Удаляем…' : 'Удалить'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
