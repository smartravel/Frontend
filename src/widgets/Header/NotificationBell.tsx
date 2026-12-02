import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined'
import DoneAllOutlinedIcon from '@mui/icons-material/DoneAllOutlined'
import EventOutlinedIcon from '@mui/icons-material/EventOutlined'
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined'
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined'
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined'
import PollOutlinedIcon from '@mui/icons-material/PollOutlined'
import RefreshOutlinedIcon from '@mui/icons-material/Refresh'
import {
  Alert,
  Badge,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  IconButton,
  Popover,
  Stack,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { notificationsApi, type NotificationItem } from '../../entities/notifications'
import { ApiError } from '../../shared/api'
import { pluralize } from '../../shared/lib/date'

type NotificationColors = {
  background: string
  color: string
}

function getNotificationColors(type: string): NotificationColors {
  switch (type) {
    case 'trip_countdown':
      return { background: '#FDEBDB', color: '#8A4A12' }
    case 'poll_created':
      return { background: '#DDF1F2', color: '#0A5E66' }
    case 'deadline_reminder':
      return { background: '#FCE4D9', color: '#9A3412' }
    case 'expense_created':
      return { background: '#E6F2EA', color: '#2F6B45' }
    case 'member_joined':
      return { background: '#E1ECFB', color: '#2F4F86' }
    default:
      return { background: '#EEF1F5', color: '#5B6576' }
  }
}

function NotificationTypeIcon({ type }: { type: string }) {
  switch (type) {
    case 'trip_countdown':
      return <AccessTimeOutlinedIcon fontSize="small" />
    case 'poll_created':
      return <PollOutlinedIcon fontSize="small" />
    case 'deadline_reminder':
      return <EventOutlinedIcon fontSize="small" />
    case 'expense_created':
      return <PaymentsOutlinedIcon fontSize="small" />
    case 'member_joined':
      return <PersonAddAlt1OutlinedIcon fontSize="small" />
    default:
      return <NotificationsNoneOutlinedIcon fontSize="small" />
  }
}

function getString(payload: NotificationItem['payload'], key: string, fallback = '') {
  const value = payload[key]
  return typeof value === 'string' ? value : fallback
}

function getNumber(payload: NotificationItem['payload'], key: string, fallback = 0) {
  const value = payload[key]
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : fallback
}

function getNotificationMessage(item: NotificationItem) {
  const payload = item.payload

  switch (item.type) {
    case 'trip_countdown': {
      const title = getString(payload, 'trip_title', 'Поездка')
      const days = getNumber(payload, 'days_left')
      return `До поездки «${title}» осталось ${days} ${pluralize(days, ['день', 'дня', 'дней'])}`
    }
    case 'poll_created': {
      const actor = getString(payload, 'actor_name', 'Участник')
      const avatar = getString(payload, 'actor_avatar')
      const action = getString(payload, 'actor_action', 'создал опрос')
      const title = getString(payload, 'poll_title', 'Новый опрос')
      return `${avatar ? `${avatar} ` : ''}${actor} ${action} «${title}»`
    }
    case 'deadline_reminder': {
      const title = getString(payload, 'title', 'Важное дело')
      const days = getNumber(payload, 'days_left')
      if (days < 0) {
        const overdue = Math.abs(days)
        return `Просрочено на ${overdue} ${pluralize(overdue, ['день', 'дня', 'дней'])}: «${title}»`
      }
      if (days === 0) return `Сегодня: «${title}»`
      if (days === 1) return `Завтра: «${title}»`
      return `Через ${days} ${pluralize(days, ['день', 'дня', 'дней'])}: «${title}»`
    }
    case 'expense_created': {
      const actor = getString(payload, 'actor_name', 'Участник')
      const avatar = getString(payload, 'actor_avatar')
      const action = getString(payload, 'actor_action', 'добавил(а) трату')
      const title = getString(payload, 'expense_title', 'Новая трата')
      const amount = getNumber(payload, 'amount', Number.NaN)
      const currency = getString(payload, 'currency', '₽')
      const formattedAmount = Number.isFinite(amount)
        ? ` · ${new Intl.NumberFormat('ru-RU').format(amount)} ${currency}`
        : ''
      return `${avatar ? `${avatar} ` : ''}${actor} ${action} «${title}»${formattedAmount}`
    }
    case 'member_joined': {
      const actor = getString(payload, 'actor_name', 'Участник')
      const avatar = getString(payload, 'actor_avatar')
      const action = getString(payload, 'actor_action', 'присоединился(ась) к поездке')
      return `${avatar ? `${avatar} ` : ''}${actor} ${action}`
    }
    default:
      return getString(payload, 'message', 'Новое уведомление')
  }
}

function formatRelativeTime(value: string) {
  const timestamp = new Date(value).getTime()
  if (!Number.isFinite(timestamp)) return ''

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (seconds < 60) return 'только что'

  const relative = new Intl.RelativeTimeFormat('ru-RU', { numeric: 'auto' })
  if (seconds < 60 * 60) return relative.format(-Math.floor(seconds / 60), 'minute')
  if (seconds < 24 * 60 * 60) return relative.format(-Math.floor(seconds / 3600), 'hour')
  if (seconds < 30 * 24 * 60 * 60) return relative.format(-Math.floor(seconds / 86_400), 'day')

  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(
    new Date(value),
  )
}

function getNotificationDestination(item: NotificationItem) {
  if (!item.trip_id) return null
  if (item.type === 'poll_created') return `/trips/${item.trip_id}/polls`
  if (item.type === 'expense_created') return `/trips/${item.trip_id}/expenses`
  if (item.type === 'deadline_reminder') return `/trips/${item.trip_id}/dates`
  return `/trips/${item.trip_id}`
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message
  return 'Не удалось загрузить уведомления. Попробуйте ещё раз.'
}

function NotificationRow({
  item,
  pending,
  onClick,
}: {
  item: NotificationItem
  pending: boolean
  onClick: () => void
}) {
  const unread = item.read_at === null
  const colors = getNotificationColors(item.type)

  return (
    <ButtonBase
      component="button"
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-label={`${getNotificationMessage(item)}. ${unread ? 'Не прочитано' : 'Прочитано'}`}
      sx={{
        display: 'flex',
        width: '100%',
        justifyContent: 'flex-start',
        alignItems: 'flex-start',
        gap: 1.5,
        px: 2.25,
        py: 1.75,
        borderTop: '1px solid #EEF1F5',
        textAlign: 'left',
        bgcolor: unread ? '#FBFDFD' : '#FFFFFF',
        '&:hover': { bgcolor: unread ? '#F3FAFA' : '#F8FAFC' },
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          width: 8,
          height: 8,
          flex: '0 0 8px',
          mt: 0.9,
          borderRadius: '50%',
          bgcolor: unread ? '#F28F3B' : 'transparent',
        }}
      />
      <Box
        aria-hidden="true"
        sx={{
          width: 36,
          height: 36,
          flex: '0 0 36px',
          borderRadius: '12px',
          bgcolor: colors.background,
          color: colors.color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <NotificationTypeIcon type={item.type} />
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: unread ? 700 : 500,
            lineHeight: 1.4,
            color: unread ? '#1B2433' : '#3D4757',
            overflowWrap: 'anywhere',
          }}
        >
          {getNotificationMessage(item)}
        </Typography>
        <Typography sx={{ mt: 0.4, fontSize: 12, color: '#5B6576' }}>
          {formatRelativeTime(item.created_at)}
        </Typography>
      </Box>
    </ButtonBase>
  )
}

export function NotificationBell() {
  const navigate = useNavigate()
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [savingAll, setSavingAll] = useState(false)

  const open = Boolean(anchorEl)

  const loadNotifications = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setError('')

    try {
      const result = await notificationsApi.getList()
      setItems(result.items)
      setUnreadCount(result.unread_count)
    } catch (loadError) {
      setError(getErrorMessage(loadError))
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadNotifications(true)
  }, [loadNotifications])

  function handleOpen(event: MouseEvent<HTMLButtonElement>) {
    setAnchorEl(event.currentTarget)
    void loadNotifications(false)
  }

  async function handleMarkAllRead() {
    setSavingAll(true)
    setError('')
    try {
      await notificationsApi.markAllRead()
      const readAt = new Date().toISOString()
      setItems((current) =>
        current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })),
      )
      setUnreadCount(0)
    } catch (markError) {
      setError(getErrorMessage(markError))
    } finally {
      setSavingAll(false)
    }
  }

  async function handleNotificationClick(item: NotificationItem) {
    setPendingId(item.id)
    setError('')
    try {
      if (item.read_at === null) {
        await notificationsApi.markRead(item.id)
        const readAt = new Date().toISOString()
        setItems((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, read_at: readAt } : entry,
          ),
        )
        setUnreadCount((current) => Math.max(0, current - 1))
      }

      setAnchorEl(null)
      const destination = getNotificationDestination(item)
      if (destination) navigate(destination)
    } catch (markError) {
      setError(getErrorMessage(markError))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <>
      <IconButton
        id="notifications-button"
        aria-label={unreadCount > 0 ? `Уведомления, ${unreadCount} новых` : 'Уведомления'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? 'notifications-popover' : undefined}
        onClick={handleOpen}
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: '12px',
          width: 44,
          height: 44,
        }}
      >
        <Badge
          badgeContent={unreadCount}
          max={99}
          invisible={unreadCount === 0}
          overlap="circular"
          sx={{
            '& .MuiBadge-badge': {
              bgcolor: '#F28F3B',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: 10,
              minWidth: 20,
              height: 20,
              border: '2px solid #FFFFFF',
            },
          }}
        >
          <NotificationsNoneOutlinedIcon />
        </Badge>
      </IconButton>

      <Popover
        id="notifications-popover"
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              width: { xs: 'calc(100vw - 24px)', sm: 420 },
              maxWidth: 'calc(100vw - 24px)',
              borderRadius: '18px',
              overflow: 'hidden',
              boxShadow: '0 16px 40px rgba(27, 36, 51, 0.16)',
            },
          },
        }}
      >
        <Box sx={{ bgcolor: '#FFFFFF', display: 'flex', flexDirection: 'column', maxHeight: 560 }}>
          <Stack
            direction="row"
            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, px: 2.25, py: 1.75 }}
          >
            <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, color: '#1B2433' }}>
              Уведомления
            </Typography>
            <Button
              size="small"
              color="inherit"
              startIcon={<DoneAllOutlinedIcon />}
              onClick={() => void handleMarkAllRead()}
              disabled={unreadCount === 0 || savingAll || loading}
              sx={{ color: '#0A5E66', fontWeight: 700, textTransform: 'none', whiteSpace: 'nowrap' }}
            >
              {savingAll ? 'Сохраняем…' : 'Прочитать все'}
            </Button>
          </Stack>

          {error && (
            <Alert
              severity="error"
              sx={{ mx: 2, mb: 1.5 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  startIcon={<RefreshOutlinedIcon />}
                  onClick={() => void loadNotifications(true)}
                >
                  Повторить
                </Button>
              }
            >
              {error}
            </Alert>
          )}

          <Box sx={{ overflowY: 'auto', minHeight: 0 }}>
            {loading ? (
              <Box sx={{ py: 5, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={28} aria-label="Загрузка уведомлений" />
              </Box>
            ) : items.length === 0 ? (
              <Box sx={{ px: 3, py: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, textAlign: 'center' }}>
                <NotificationsNoneOutlinedIcon sx={{ fontSize: 32, color: '#9AA5B1' }} />
                <Typography sx={{ fontWeight: 700, color: '#1B2433' }}>Пока нет уведомлений</Typography>
                <Typography sx={{ fontSize: 13, color: '#5B6576' }}>
                  Новые события поездок появятся здесь
                </Typography>
              </Box>
            ) : (
              items.map((item) => (
                <NotificationRow
                  key={item.id}
                  item={item}
                  pending={pendingId === item.id}
                  onClick={() => void handleNotificationClick(item)}
                />
              ))
            )}
          </Box>

          {!loading && items.length > 0 && (
            <Box sx={{ px: 2.25, py: 1.75, borderTop: '1px solid #EEF1F5', textAlign: 'center' }}>
              <Typography sx={{ fontSize: 12, color: '#5B6576' }}>
                Это все уведомления за последние 30 дней
              </Typography>
            </Box>
          )}
        </Box>
      </Popover>
    </>
  )
}
