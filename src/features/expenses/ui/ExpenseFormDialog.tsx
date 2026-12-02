import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  IconButton,
} from '@mui/material'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { CreateExpenseRequest, Expense, ExpenseShareInput } from '../../../entities/expenses'
import type { Member } from '../../../entities/trip'

type SplitMode = 'equal' | 'custom'
type ShareDraft = { user_id: string; included: boolean; amount: string }

type Props = {
  open: boolean
  members: Member[]
  currentUserId: string
  expense: Expense | null
  saving: boolean
  error: string
  onClose: () => void
  onSubmit: (data: CreateExpenseRequest) => void
}

function moneyToCents(value: string | number) {
  const normalized = String(value).trim().replace(/\s/g, '').replace(',', '.')
  if (!normalized) return 0
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN
}

function centsToInput(cents: number) {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

function formatMoney(cents: number) {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

function splitEvenly(totalCents: number, userIds: string[]) {
  if (!userIds.length || !Number.isFinite(totalCents)) return new Map<string, number>()
  const base = Math.floor(totalCents / userIds.length)
  let remainder = totalCents - base * userIds.length
  return new Map(
    userIds.map((userId) => {
      const cents = base + (remainder > 0 ? 1 : 0)
      remainder -= remainder > 0 ? 1 : 0
      return [userId, cents] as const
    }),
  )
}

function sharesAreEqual(shares: Expense['shares']) {
  if (shares.length < 2) return true
  const values = shares.map((share) => moneyToCents(share.share_amount))
  return Math.max(...values) - Math.min(...values) <= 1
}

export function ExpenseFormDialog({
  open,
  members,
  currentUserId,
  expense,
  saving,
  error,
  onClose,
  onSubmit,
}: Props) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [spentAt, setSpentAt] = useState(new Date().toISOString().slice(0, 10))
  const [paidBy, setPaidBy] = useState(currentUserId)
  const [splitMode, setSplitMode] = useState<SplitMode>('equal')
  const [shareDrafts, setShareDrafts] = useState<ShareDraft[]>([])
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (!open) return
    setTitle(expense?.title ?? '')
    setAmount(expense ? centsToInput(moneyToCents(expense.amount)) : '')
    setSpentAt(expense?.spent_at ?? new Date().toISOString().slice(0, 10))
    setPaidBy(expense?.paid_by ?? currentUserId)
    const equal = expense ? sharesAreEqual(expense.shares) : true
    setSplitMode(equal ? 'equal' : 'custom')
    setShareDrafts(
      members.map((member) => {
        const existing = expense?.shares.find((share) => share.user_id === member.user_id)
        return {
          user_id: member.user_id,
          included: expense ? Boolean(existing) : true,
          amount: existing ? centsToInput(moneyToCents(existing.share_amount)) : '',
        }
      }),
    )
    setLocalError('')
  }, [open, expense, members, currentUserId])

  const totalCents = moneyToCents(amount)
  const selected = shareDrafts.filter((share) => share.included)
  const equalShares = useMemo(
    () =>
      splitEvenly(
        totalCents,
        selected.map((share) => share.user_id),
      ),
    [totalCents, selected.map((share) => share.user_id).join('|')],
  )
  const customTotalCents = selected.reduce(
    (sum, share) => sum + (moneyToCents(share.amount) || 0),
    0,
  )
  const splitTotalCents =
    splitMode === 'equal'
      ? [...equalShares.values()].reduce((sum, value) => sum + value, 0)
      : customTotalCents
  const difference = Number.isFinite(totalCents) ? totalCents - splitTotalCents : 0
  const sharesValid = selected.length > 0 && (splitMode === 'equal' || difference === 0)
  const amountValid = Number.isFinite(totalCents) && totalCents > 0
  const canSubmit = Boolean(
    title.trim() && spentAt && paidBy && amountValid && sharesValid && !saving,
  )

  function toggleMember(userId: string, included: boolean) {
    setShareDrafts((current) =>
      current.map((share) =>
        share.user_id === userId
          ? { ...share, included, amount: included ? share.amount : '' }
          : share,
      ),
    )
  }

  function updateShare(userId: string, value: string) {
    setShareDrafts((current) =>
      current.map((share) => (share.user_id === userId ? { ...share, amount: value } : share)),
    )
  }

  function distributeRemainder() {
    if (!selected.length || !amountValid) return
    const currentTotal = customTotalCents
    if (currentTotal <= 0) {
      const even = splitEvenly(
        totalCents,
        selected.map((share) => share.user_id),
      )
      setShareDrafts((current) =>
        current.map((share) => ({
          ...share,
          amount: share.included ? centsToInput(even.get(share.user_id) ?? 0) : share.amount,
        })),
      )
      return
    }

    const next = new Map<string, number>()
    let assigned = 0
    selected.forEach((share, index) => {
      const oldCents = Math.max(0, moneyToCents(share.amount) || 0)
      const nextCents =
        index === selected.length - 1
          ? totalCents - assigned
          : Math.floor((oldCents / currentTotal) * totalCents)
      next.set(share.user_id, nextCents)
      assigned += nextCents
    })
    setShareDrafts((current) =>
      current.map((share) => ({
        ...share,
        amount: share.included ? centsToInput(next.get(share.user_id) ?? 0) : share.amount,
      })),
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError('')
    if (!title.trim()) return setLocalError('Укажите, на что была потрачена сумма.')
    if (!amountValid) return setLocalError('Введите сумму больше нуля.')
    if (!spentAt) return setLocalError('Укажите дату траты.')
    if (!members.some((member) => member.user_id === paidBy)) {
      return setLocalError('Выберите участника, который оплатил трату.')
    }
    if (!selected.length)
      return setLocalError('Выберите хотя бы одного участника для распределения.')

    let shares: ExpenseShareInput[]
    if (splitMode === 'equal') {
      shares = selected.map((share) => ({
        user_id: share.user_id,
        share_amount: (equalShares.get(share.user_id) ?? 0) / 100,
      }))
    } else {
      shares = selected.map((share) => ({
        user_id: share.user_id,
        share_amount: moneyToCents(share.amount) / 100,
      }))
      if (shares.some((share) => !Number.isFinite(share.share_amount) || share.share_amount < 0)) {
        return setLocalError('Проверьте суммы долей участников.')
      }
      if (difference !== 0) return setLocalError('Сумма долей должна совпадать с суммой траты.')
    }

    onSubmit({
      title: title.trim(),
      amount: totalCents / 100,
      paid_by: paidBy,
      spent_at: spentAt,
      shares,
    })
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            borderRadius: '24px',
            p: { xs: 1.5, sm: 2.5 },
            maxHeight: 'calc(100% - 32px)',
          },
        },
      }}
    >
      <DialogTitle
        sx={{ p: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography
          component="span"
          sx={{ fontFamily: "'Unbounded', sans-serif", fontSize: 22, fontWeight: 600 }}
        >
          {expense ? 'Редактировать трату' : 'Новая трата'}
        </Typography>
        <IconButton aria-label="Закрыть" onClick={onClose} disabled={saving}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 1, pt: '12px !important' }}>
        <Box
          component="form"
          id="expense-form"
          onSubmit={submit}
          sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}
        >
          <Stack spacing={0.75}>
            <Typography
              component="label"
              htmlFor="expense-title"
              sx={{ fontSize: 14, fontWeight: 700 }}
            >
              На что
            </Typography>
            <TextField
              id="expense-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Например, ужин в ресторане"
              slotProps={{ htmlInput: { maxLength: 200 } }}
              fullWidth
              size="small"
              sx={{ '& .MuiOutlinedInput-root': { height: 48, borderRadius: '12px' } }}
            />
          </Stack>

          <Box
            sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.75 }}
          >
            <Stack spacing={0.75}>
              <Typography
                component="label"
                htmlFor="expense-amount"
                sx={{ fontSize: 14, fontWeight: 700 }}
              >
                Сумма
              </Typography>
              <TextField
                id="expense-amount"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                type="number"
                slotProps={{
                  htmlInput: { min: 0.01, step: 0.01 },
                  input: { endAdornment: <InputAdornment position="end">₽</InputAdornment> },
                }}
                placeholder="0"
                size="small"

                sx={{ '& .MuiOutlinedInput-root': { height: 48, borderRadius: '12px' } }}
              />
            </Stack>
            <Stack spacing={0.75}>
              <Typography
                component="label"
                htmlFor="expense-date"
                sx={{ fontSize: 14, fontWeight: 700 }}
              >
                Когда
              </Typography>
              <TextField
                id="expense-date"
                value={spentAt}
                onChange={(event) => setSpentAt(event.target.value)}
                type="date"
                size="small"
                sx={{ '& .MuiOutlinedInput-root': { height: 48, borderRadius: '12px' } }}
              />
            </Stack>
          </Box>

          <Stack spacing={0.75}>
            <Typography
              component="label"
              htmlFor="expense-payer"
              sx={{ fontSize: 14, fontWeight: 700 }}
            >
              Кто платил
            </Typography>
            <FormControl fullWidth size="small">
              <InputLabel id="expense-payer-label">Участник</InputLabel>
              <Select
                labelId="expense-payer-label"
                id="expense-payer"
                value={paidBy}
                label="Участник"
                onChange={(event) => setPaidBy(event.target.value)}
                sx={{ height: 48, borderRadius: '12px' }}
              >
                {members.map((member) => (
                  <MenuItem key={member.user_id} value={member.user_id}>
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                      <Avatar sx={{ width: 30, height: 30, bgcolor: '#EEF1F5', fontSize: 16 }}>
                        {member.avatar_emoji}
                      </Avatar>
                      <span>
                        {member.nickname}
                        {member.user_id === currentUserId ? ' · вы' : ''}
                      </span>
                    </Stack>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>

          <Stack spacing={1}>
            <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Как делим</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              value={splitMode}
              onChange={(_, value: SplitMode | null) => value && setSplitMode(value)}
              sx={{
                p: 0.5,
                bgcolor: '#E9EEF3',
                borderRadius: '14px',
                '& .MuiToggleButton-root': {
                  border: 0,
                  borderRadius: '10px !important',
                  minHeight: 40,
                  color: '#3D4757',
                  fontWeight: 600,
                  textTransform: 'none',
                },
                '& .Mui-selected': {
                  bgcolor: '#FFFFFF !important',
                  color: '#1B2433 !important',
                  fontWeight: 700,
                  boxShadow: '0 1px 3px rgba(27,36,51,0.12)',
                },
              }}
            >
              <ToggleButton value="equal">Поровну</ToggleButton>
              <ToggleButton value="custom">По-разному</ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          <Stack spacing={0.5}>
            {shareDrafts.map((share) => {
              const member = members.find((entry) => entry.user_id === share.user_id)
              if (!member) return null
              const previewCents = equalShares.get(share.user_id) ?? 0
              return (
                <Stack
                  key={share.user_id}
                  direction="row"
                  spacing={1}
                  sx={{ minHeight: 46, alignItems: 'center' }}
                >
                  <Checkbox
                    checked={share.included}
                    onChange={(event) => toggleMember(share.user_id, event.target.checked)}
                    size="small"
                    sx={{ p: 0.5, color: 'primary.main' }}
                    slotProps={{
                      input: { 'aria-label': `Включить ${member.nickname} в разделение` },
                    }}
                  />
                  <Avatar sx={{ width: 30, height: 30, bgcolor: '#EEF1F5', fontSize: 16 }}>
                    {member.avatar_emoji}
                  </Avatar>
                  <Typography sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600 }}>
                    {member.nickname}
                  </Typography>
                  {share.included &&
                    (splitMode === 'equal' ? (
                      <Typography
                        sx={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatMoney(previewCents)} ₽
                      </Typography>
                    ) : (
                      <TextField
                        value={share.amount}
                        onChange={(event) => updateShare(share.user_id, event.target.value)}
                        type="number"
                        slotProps={{
                          htmlInput: {
                            min: 0,
                            step: 0.01,
                            'aria-label': `Доля ${member.nickname}`,
                          },
                        }}
                        size="small"
                        sx={{
                          width: 116,
                          '& .MuiOutlinedInput-root': { height: 42, borderRadius: '12px' },
                        }}
                      />
                    ))}
                </Stack>
              )
            })}
          </Stack>

          {splitMode === 'custom' && amountValid && difference !== 0 && (
            <Alert
              severity={difference > 0 ? 'warning' : 'error'}
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={distributeRemainder}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Распределить остаток
                </Button>
              }
              sx={{ alignItems: 'center', borderRadius: '14px' }}
            >
              Доли: {formatMoney(customTotalCents)} ₽.{' '}
              {difference > 0 ? 'Не хватает' : 'Превышение'} {formatMoney(Math.abs(difference))} ₽.
            </Alert>
          )}

          {(localError || error) && <Alert severity="error">{localError || error}</Alert>}

          <Stack
            direction={{ xs: 'column-reverse', sm: 'row' }}
            spacing={1.25}
            sx={{ justifyContent: 'flex-end' }}
          >
            <Button
              variant="outlined"
              onClick={onClose}
              disabled={saving}
              sx={{ borderColor: '#C9D3DF', color: '#1B2433' }}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              form="expense-form"
              variant="contained"
              startIcon={!saving && !expense ? <AddIcon /> : undefined}
              disabled={!canSubmit}
            >
              {saving ? 'Сохраняем…' : expense ? 'Сохранить изменения' : 'Добавить трату'}
            </Button>
          </Stack>
        </Box>
      </DialogContent>
    </Dialog>
  )
}
