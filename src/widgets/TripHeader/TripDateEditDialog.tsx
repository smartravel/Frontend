import EditCalendarOutlinedIcon from '@mui/icons-material/EditCalendarOutlined'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useEffect, useState, type FormEvent } from 'react'
import type { Trip, UpdateTripDatesRequest } from '../../entities/trip'
import { formatDateRange } from '../../shared/lib/date'

type TripDateEditDialogProps = {
  open: boolean
  trip: Trip
  saving: boolean
  error: string
  onClose: () => void
  onSubmit: (data: UpdateTripDatesRequest) => void
}

export function TripDateEditDialog({
  open,
  trip,
  saving,
  error,
  onClose,
  onSubmit,
}: TripDateEditDialogProps) {
  const [startDate, setStartDate] = useState(trip.start_date)
  const [endDate, setEndDate] = useState(trip.end_date)

  useEffect(() => {
    if (!open) return
    setStartDate(trip.start_date)
    setEndDate(trip.end_date)
  }, [open, trip.start_date, trip.end_date])

  const invalid = !startDate || !endDate || endDate < startDate

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (invalid) return
    onSubmit({ start_date: startDate, end_date: endDate })
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onClose()
      }}
      fullWidth
      maxWidth="xs"
    >
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <EditCalendarOutlinedIcon color="primary" />
          Изменить даты поездки
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Сейчас: {formatDateRange(trip.start_date, trip.end_date)}
            </Typography>

            <TextField
              fullWidth
              required
              type="date"
              label="Начало поездки"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              InputLabelProps={{ shrink: true }}
            />

            <TextField
              fullWidth
              required
              type="date"
              label="Окончание поездки"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              inputProps={{ min: startDate }}
              InputLabelProps={{ shrink: true }}
              error={Boolean(startDate && endDate && endDate < startDate)}
              helperText={
                startDate && endDate && endDate < startDate
                  ? 'Окончание не может быть раньше начала'
                  : 'Последний день поездки включается в период'
              }
            />

            <Alert severity="info" icon={false}>
              При переносе начала поездки пункты маршрута сдвинутся на то же количество дней.
              Важные даты и напоминания останутся на прежних датах.
            </Alert>

            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button color="inherit" onClick={onClose} disabled={saving}>
            Отмена
          </Button>
          <Button type="submit" variant="contained" disabled={saving || invalid}>
            {saving ? 'Сохраняем…' : 'Сохранить даты'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
