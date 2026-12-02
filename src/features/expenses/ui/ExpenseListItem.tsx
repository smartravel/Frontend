import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined'
import DirectionsCarOutlinedIcon from '@mui/icons-material/DirectionsCarOutlined'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined'
import TrainOutlinedIcon from '@mui/icons-material/TrainOutlined'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import { Avatar, Box, IconButton, Menu, MenuItem, Paper, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import type { Expense } from '../../../entities/expenses'
import type { Member } from '../../../entities/trip'

type Props = {
  expense: Expense
  members: Member[]
  currentUserId: string
  disabled?: boolean
  onEdit: (expense: Expense) => void
  onDelete: (expense: Expense) => void
}

function toCents(value: number | string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}

function formatMoney(value: number | string) {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(Number(value) || 0)} ₽`
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)
}

function getCategoryIcon(title: string) {
  const value = title.toLocaleLowerCase()
  if (/поезд|билет|вокзал|электрич/.test(value)) return <TrainOutlinedIcon />
  if (/квартир|отел|гостиниц|жиль/.test(value)) return <ApartmentOutlinedIcon />
  if (/ужин|обед|завтрак|кафе|ресторан|еда/.test(value)) return <RestaurantOutlinedIcon />
  if (/такси|трансфер|автобус|транспорт/.test(value)) return <DirectionsCarOutlinedIcon />
  return <ReceiptLongOutlinedIcon />
}

export function ExpenseListItem({
  expense,
  members,
  currentUserId,
  disabled,
  onEdit,
  onDelete,
}: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const payer = members.find((member) => member.user_id === expense.paid_by)
  const myShare = expense.shares.find((share) => share.user_id === currentUserId)
  const shareAmounts = expense.shares.map((share) => toCents(share.share_amount))
  const equal =
    shareAmounts.length < 2 || Math.max(...shareAmounts) - Math.min(...shareAmounts) <= 1
  const splitLabel = equal ? `поровну на ${expense.shares.length}` : 'по-разному'

  return (
    <Paper
      variant="outlined"
      sx={{
        px: { xs: 1.5, sm: 2.75 },
        py: 1.75,
        border: 0,
        borderTop: '1px solid #EEF1F5',
        borderRadius: 0,
        display: 'flex',
        alignItems: 'center',
        gap: { xs: 1.25, sm: 1.75 },
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Box
        sx={{
          width: 44,
          height: 44,
          flex: 'none',
          borderRadius: '14px',
          bgcolor: '#E1ECFB',
          color: '#2F4F86',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          '& svg': { fontSize: 21 },
        }}
      >
        {getCategoryIcon(expense.title)}
      </Box>

      <Stack spacing={0.25} sx={{ flex: '1 1 auto', minWidth: 0 }}>
        <Typography
          sx={{ fontSize: { xs: 14, sm: 16 }, fontWeight: 700, overflowWrap: 'anywhere' }}
        >
          {expense.title}
        </Typography>
        <Stack
          direction="row"
          spacing={0.5}
          useFlexGap
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          {payer && (
            <Avatar sx={{ width: 19, height: 19, fontSize: 11, bgcolor: '#EEF1F5' }}>
              {payer.avatar_emoji}
            </Avatar>
          )}
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {expense.paid_by === currentUserId
              ? 'платили вы'
              : `оплатил(а) ${payer?.nickname ?? 'участник'}`}
            {' · '}
            {formatDate(expense.spent_at)}
            {' · '}
            {splitLabel}
          </Typography>
        </Stack>
      </Stack>

      <Stack spacing={0.25} sx={{ alignItems: 'flex-end', flex: 'none' }}>
        <Typography
          sx={{
            fontSize: 15,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {formatMoney(expense.amount)}
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          ваша доля {formatMoney(myShare?.share_amount ?? 0)}
        </Typography>
      </Stack>

      <IconButton
        aria-label={`Действия: ${expense.title}`}
        onClick={(event) => setAnchor(event.currentTarget)}
        disabled={disabled}
        sx={{ flex: 'none', color: 'text.secondary' }}
      >
        <MoreHorizIcon />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem
          onClick={() => {
            setAnchor(null)
            onEdit(expense)
          }}
        >
          Редактировать
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null)
            onDelete(expense)
          }}
          sx={{ color: 'error.main' }}
        >
          Удалить
        </MenuItem>
      </Menu>
    </Paper>
  )
}
