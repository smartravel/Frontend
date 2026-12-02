import AddIcon from '@mui/icons-material/Add'
import RefreshOutlinedIcon from '@mui/icons-material/Refresh'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { expensesApi, type CreateExpenseRequest, type Expense } from '../../entities/expenses'
import { useTripContext } from '../../entities/trip'
import { useSession } from '../../entities/user'
import { ApiError } from '../../shared/api'
import { ExpenseFormDialog, ExpenseListItem } from '../../features/expenses'

function toCents(value: number | string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}

function formatMoney(valueInCents: number) {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(valueInCents / 100)} ₽`
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

export function ExpensesPage() {
  const { tripId = '' } = useParams()
  const { members, subscribe } = useTripContext()
  const currentUser = useSession((state) => state.user)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [snackbar, setSnackbar] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null)

  const loadExpenses = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true)
      setPageError('')
      try {
        const result = await expensesApi.getList(tripId)
        setExpenses(
          [...result].sort(
            (a, b) =>
              b.spent_at.localeCompare(a.spent_at) || b.created_at.localeCompare(a.created_at),
          ),
        )
      } catch (error) {
        setPageError(getErrorMessage(error, 'Не удалось загрузить расходы. Попробуйте ещё раз.'))
      } finally {
        if (showLoader) setLoading(false)
      }
    },
    [tripId],
  )

  useEffect(() => {
    void loadExpenses()
  }, [loadExpenses])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.entity === 'expense') void loadExpenses(false)
      }),
    [loadExpenses, subscribe],
  )

  const summary = useMemo(() => {
    const userId = currentUser?.id ?? ''
    const total = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0)
    const myShare = expenses.reduce((sum, expense) => {
      const share = expense.shares.find((entry) => entry.user_id === userId)
      return sum + (share ? toCents(share.share_amount) : 0)
    }, 0)
    const paidByMe = expenses.reduce(
      (sum, expense) => sum + (expense.paid_by === userId ? toCents(expense.amount) : 0),
      0,
    )
    return { total, myShare, paidByMe, net: paidByMe - myShare }
  }, [expenses, currentUser?.id])

  function openCreateForm() {
    setEditingExpense(null)
    setFormError('')
    setFormOpen(true)
  }

  function openEditForm(expense: Expense) {
    setEditingExpense(expense)
    setFormError('')
    setFormOpen(true)
  }

  async function saveExpense(data: CreateExpenseRequest) {
    setSaving(true)
    setFormError('')
    try {
      if (editingExpense) {
        const updated = await expensesApi.update(tripId, editingExpense.id, data)
        setExpenses((current) =>
          current.map((expense) => (expense.id === updated.id ? updated : expense)),
        )
        setSnackbar('Изменения сохранены')
      } else {
        const created = await expensesApi.create(tripId, data)
        setExpenses((current) => [created, ...current])
        setSnackbar('Трата добавлена')
      }
      setFormOpen(false)
      setEditingExpense(null)
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
          'Не удалось сохранить трату. Проверьте данные и попробуйте ещё раз.',
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  async function deleteExpense() {
    if (!deletingExpense) return
    setBusyId(deletingExpense.id)
    setPageError('')
    try {
      await expensesApi.delete(tripId, deletingExpense.id)
      setExpenses((current) => current.filter((expense) => expense.id !== deletingExpense.id))
      setSnackbar('Трата удалена')
      setDeletingExpense(null)
    } catch (error) {
      setPageError(getErrorMessage(error, 'Не удалось удалить трату. Попробуйте ещё раз.'))
    } finally {
      setBusyId(null)
    }
  }

  const userIsOwed = summary.net > 0
  const netTitle = summary.net > 0 ? 'Вам должны' : summary.net < 0 ? 'Вы должны' : 'Вы в расчёте'

  return (
    <Box sx={{ maxWidth: 1200, width: '100%', mx: 'auto', pb: 5 }}>
      {pageError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => void loadExpenses()}
              startIcon={<RefreshOutlinedIcon />}
            >
              Повторить
            </Button>
          }
        >
          {pageError}
        </Alert>
      )}

      {loading ? (
        <Box
          sx={{ minHeight: 320, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <CircularProgress aria-label="Загрузка расходов" />
        </Box>
      ) : (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                lg: 'repeat(3, minmax(0, 1fr))',
              },
              gap: 2,
            }}
          >
            <SummaryCard
              title="Всего потратили"
              value={formatMoney(summary.total)}
              caption={`${expenses.length} ${getExpenseWord(expenses.length)}`}
            />
            <SummaryCard
              title="Ваша доля"
              value={formatMoney(summary.myShare)}
              caption={`вы заплатили ${formatMoney(summary.paidByMe)}`}
            />
            <SummaryCard
              title={netTitle}
              value={formatMoney(Math.abs(summary.net))}
              caption="разница между оплатами и вашей долей"
              highlighted
              positive={userIsOwed}
            />
          </Box>

          <Paper
            variant="outlined"
            sx={{ borderRadius: '20px', overflow: 'hidden', bgcolor: '#FFFFFF' }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: 'space-between',
                p: { xs: 2, sm: 2.75 },
              }}
            >
              <Typography
                component="h2"
                sx={{ fontFamily: "'Unbounded', sans-serif", fontWeight: 600, fontSize: 18 }}
              >
                Траты
              </Typography>
              <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateForm}>
                Добавить трату
              </Button>
            </Stack>

            {expenses.length ? (
              expenses.map((expense) => (
                <ExpenseListItem
                  key={expense.id}
                  expense={expense}
                  members={members}
                  currentUserId={currentUser?.id ?? ''}
                  disabled={busyId === expense.id}
                  onEdit={openEditForm}
                  onDelete={setDeletingExpense}
                />
              ))
            ) : (
              <Stack
                spacing={1.25}
                sx={{
                  alignItems: 'center',
                  px: 3,
                  py: 6,
                  borderTop: '1px solid #EEF1F5',
                  textAlign: 'center',
                }}
              >
                <ReceiptLongOutlinedIcon sx={{ fontSize: 42, color: 'text.secondary' }} />
                <Typography sx={{ fontWeight: 700 }}>Пока нет расходов</Typography>
                <Typography color="text.secondary" variant="body2" sx={{ maxWidth: 420 }}>
                  Добавьте первую трату, укажите плательщика и распределите сумму между участниками
                  поездки.
                </Typography>
                <Button
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={openCreateForm}
                  sx={{ mt: 1 }}
                >
                  Добавить первую трату
                </Button>
              </Stack>
            )}
          </Paper>
        </Stack>
      )}

      <ExpenseFormDialog
        open={formOpen}
        members={members}
        currentUserId={currentUser?.id ?? ''}
        expense={editingExpense}
        saving={saving}
        error={formError}
        onClose={() => {
          if (!saving) setFormOpen(false)
        }}
        onSubmit={(data) => void saveExpense(data)}
      />

      <Dialog
        open={Boolean(deletingExpense)}
        onClose={() => setDeletingExpense(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontFamily: "'Unbounded', sans-serif", fontSize: 18 }}>
          Удалить трату?
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            Запись «{deletingExpense?.title}» будет удалена из расходов поездки.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2.5, pt: 1 }}>
          <Button
            variant="outlined"
            onClick={() => setDeletingExpense(null)}
            disabled={Boolean(busyId)}
          >
            Отмена
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void deleteExpense()}
            disabled={Boolean(busyId)}
          >
            {busyId ? 'Удаляем…' : 'Удалить'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={3000}
        onClose={() => setSnackbar('')}
        message={snackbar}
      />
    </Box>
  )
}

function SummaryCard({
  title,
  value,
  caption,
  highlighted = false,
  positive = true,
}: {
  title: string
  value: string
  caption: string
  highlighted?: boolean
  positive?: boolean
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.5,
        borderRadius: '20px',
        borderColor: highlighted ? 'transparent' : '#E3E8EF',
        bgcolor: highlighted ? (positive ? '#DDF1F2' : '#FDEBDB') : '#FFFFFF',
        color: highlighted ? (positive ? '#0A4F56' : '#8A4A12') : '#1B2433',
        display: 'flex',
        flexDirection: 'column',
        gap: 0.75,
      }}
    >
      <Typography
        sx={{ fontSize: 14, fontWeight: 600, color: highlighted ? 'inherit' : 'text.secondary' }}
      >
        {title}
      </Typography>
      <Typography
        sx={{
          fontFamily: "'Unbounded', sans-serif",
          fontSize: 25,
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </Typography>
      <Typography sx={{ fontSize: 13, color: highlighted ? 'inherit' : 'text.secondary' }}>
        {caption}
      </Typography>
    </Paper>
  )
}

function getExpenseWord(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'трата'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'траты'
  return 'трат'
}
