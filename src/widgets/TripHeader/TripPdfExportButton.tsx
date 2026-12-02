import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined'
import { Alert, Button, Snackbar, Tooltip } from '@mui/material'
import { useState } from 'react'
import { checklistApi, type ChecklistItem } from '../../entities/checklist'
import { datesApi, type TripDeadline } from '../../entities/dates'
import { expensesApi, type Expense } from '../../entities/expenses'
import { itineraryApi, type ItineraryItem } from '../../entities/itinerary'
import type { Member, Trip } from '../../entities/trip'
import { useSession } from '../../entities/user'
import { formatDateRange } from '../../shared/lib/date'

type TripPdfExportButtonProps = {
  trip: Trip
  members: Member[]
}

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]
  })
}

function formatDate(value: string) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function formatMoney(value: number | string) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  return `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)} ₽`
}

function toCents(value: number | string) {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function formatCents(value: number) {
  return formatMoney(value / 100)
}

function emptyState(message: string, columns = 1) {
  return `<tr><td colspan="${columns}" class="empty">${escapeHtml(message)}</td></tr>`
}

function table(headers: string[], rows: string, widths = '') {
  return `
    <table ${widths ? `style="width:${widths}"` : ''}>
      <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `
}

function createSettlementRows(expenses: Expense[], members: Member[]) {
  const balances = new Map(members.map((member) => [member.user_id, 0]))
  for (const expense of expenses) {
    balances.set(
      expense.paid_by,
      (balances.get(expense.paid_by) ?? 0) + toCents(expense.amount),
    )
    for (const share of expense.shares) {
      balances.set(
        share.user_id,
        (balances.get(share.user_id) ?? 0) - toCents(share.share_amount),
      )
    }
  }

  const creditors = members
    .map((member) => ({ member, amount: balances.get(member.user_id) ?? 0 }))
    .filter((entry) => entry.amount > 0)
    .map((entry) => ({ ...entry, amount: entry.amount }))
  const debtors = members
    .map((member) => ({ member, amount: -(balances.get(member.user_id) ?? 0) }))
    .filter((entry) => entry.amount > 0)
    .map((entry) => ({ ...entry, amount: entry.amount }))

  const transfers: Array<{ from: Member; to: Member; amount: number }> = []
  let debtorIndex = 0
  let creditorIndex = 0

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]
    const creditor = creditors[creditorIndex]
    const amount = Math.min(debtor.amount, creditor.amount)

    if (amount > 0) {
      transfers.push({ from: debtor.member, to: creditor.member, amount })
      debtor.amount -= amount
      creditor.amount -= amount
    }

    if (debtor.amount === 0) debtorIndex += 1
    if (creditor.amount === 0) creditorIndex += 1
  }

  return transfers
}

function buildPdfHtml({
  trip,
  members,
  itinerary,
  sharedChecklist,
  personalChecklist,
  expenses,
  deadlines,
  currentUserName,
}: {
  trip: Trip
  members: Member[]
  itinerary: ItineraryItem[]
  sharedChecklist: ChecklistItem[]
  personalChecklist: ChecklistItem[]
  expenses: Expense[]
  deadlines: TripDeadline[]
  currentUserName: string
}) {
  const memberNames = new Map(members.map((member) => [member.user_id, member.nickname]))
  const routeGroups = new Map<string, ItineraryItem[]>()

  for (const item of [...itinerary].sort(
    (first, second) =>
      first.day_date.localeCompare(second.day_date) || first.position - second.position,
  )) {
    const items = routeGroups.get(item.day_date) ?? []
    items.push(item)
    routeGroups.set(item.day_date, items)
  }

  const routeHtml =
    [...routeGroups.entries()]
      .map(
        ([date, items]) => `
          <div class="day">
            <h3>${escapeHtml(formatDate(date))}</h3>
            <ol>
              ${items
                .map(
                  (item) => `
                    <li>
                      <div class="item-title">
                        ${item.time ? `<span class="time">${escapeHtml(item.time)}</span>` : ''}
                        ${escapeHtml(item.title)}
                      </div>
                      ${item.note ? `<p>${escapeHtml(item.note)}</p>` : ''}
                    </li>
                  `,
                )
                .join('')}
            </ol>
          </div>
        `,
      )
      .join('') || '<p class="empty-text">Маршрут пока не заполнен.</p>'

  const checklistRows = (items: ChecklistItem[]) =>
    items
      .map((item) => {
        const assignee = item.assignee_id ? memberNames.get(item.assignee_id) ?? 'Участник' : 'Не назначено'
        return `
          <tr>
            <td class="check">${item.is_checked ? '✓' : '□'}</td>
            <td>${escapeHtml(item.title)}</td>
            <td>${escapeHtml(assignee)}</td>
            <td>${item.is_checked ? 'Готово' : 'Не выполнено'}</td>
          </tr>
        `
      })
      .join('')

  const sharedRows = checklistRows(sharedChecklist) || emptyState('Общий чеклист пуст', 4)
  const personalRows =
    checklistRows(personalChecklist) || emptyState('Личный чеклист пуст', 4)

  const totalExpenses = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0)
  const expenseRows =
    expenses
      .slice()
      .sort((first, second) => first.spent_at.localeCompare(second.spent_at))
      .map((expense) => {
        const payer = memberNames.get(expense.paid_by) ?? 'Участник'
        const shares = expense.shares
          .map(
            (share) =>
              `${escapeHtml(memberNames.get(share.user_id) ?? 'Участник')}: ${escapeHtml(formatMoney(share.share_amount))}`,
          )
          .join('<br>')
        return `
          <tr>
            <td>${escapeHtml(formatDate(expense.spent_at))}</td>
            <td><strong>${escapeHtml(expense.title)}</strong><br><span class="muted">Оплатил(а): ${escapeHtml(payer)}</span></td>
            <td class="number">${escapeHtml(formatMoney(expense.amount))}</td>
            <td class="small">${shares || '—'}</td>
          </tr>
        `
      })
      .join('') || emptyState('Расходов пока нет', 4)

  const settlements = createSettlementRows(expenses, members)
  const settlementRows =
    settlements
      .map(
        (transfer) => `
          <tr>
            <td>${escapeHtml(transfer.from.nickname)}</td>
            <td>${escapeHtml(transfer.to.nickname)}</td>
            <td class="number">${escapeHtml(formatCents(transfer.amount))}</td>
          </tr>
        `,
      )
      .join('') || emptyState('По текущим расходам взаиморасчёты не требуются', 3)

  const deadlineRows =
    deadlines
      .slice()
      .sort((first, second) => first.due_date.localeCompare(second.due_date))
      .map(
        (deadline) => `
          <tr>
            <td>${escapeHtml(formatDate(deadline.due_date))}</td>
            <td>${escapeHtml(deadline.title)}</td>
            <td>${escapeHtml(
              deadline.remind_days_before.length
                ? `За ${deadline.remind_days_before
                    .slice()
                    .sort((first, second) => second - first)
                    .join(', ')} дн.`
                : 'Не настроено',
            )}</td>
          </tr>
        `,
      )
      .join('') || emptyState('Важные даты не добавлены', 3)

  const memberRows = members
    .map(
      (member) => `
        <li><span class="avatar">${escapeHtml(member.avatar_emoji)}</span>
        ${escapeHtml(member.nickname)}
        <span class="muted">${member.role === 'organizer' ? 'организатор' : 'участник'}</span></li>
      `,
    )
    .join('')

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(trip.title)} — SmartTravel</title>
  <style>
    @page { size: A4; margin: 15mm 14mm 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #1B2433; background: #fff; font: 10pt/1.5 Arial, Helvetica, sans-serif; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin: 0 0 8px; font-size: 25pt; line-height: 1.2; }
    h2 { margin: 0 0 12px; color: #0A5E66; font-size: 16pt; }
    h3 { margin: 16px 0 7px; font-size: 12pt; }
    .cover { padding: 22px 24px; margin-bottom: 22px; color: #fff; background: #0E7C86; border-radius: 12px; }
    .brand { margin-bottom: 16px; font-size: 9pt; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; opacity: .85; }
    .subtitle { margin: 0; color: #E5F5F5; font-size: 11pt; }
    .destination { margin-top: 7px; color: #E5F5F5; font-size: 10pt; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; }
    .meta span { padding: 5px 9px; border: 1px solid rgba(255,255,255,.35); border-radius: 20px; font-size: 9pt; }
    .section { margin: 0 0 22px; break-inside: auto; }
    .section-title { padding-bottom: 7px; border-bottom: 2px solid #DDF1F2; }
    .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0 18px; }
    .summary-card { padding: 10px 12px; background: #F3F8F8; border-radius: 8px; }
    .summary-label { display: block; color: #5B6576; font-size: 8pt; }
    .summary-value { display: block; margin-top: 3px; font-size: 13pt; font-weight: 700; }
    ul.members { display: flex; flex-wrap: wrap; gap: 7px 18px; margin: 0; padding: 0; list-style: none; }
    .avatar { margin-right: 5px; }
    .muted { color: #697586; font-size: 8.5pt; }
    .day { margin-bottom: 14px; break-inside: avoid; }
    ol { margin: 0; padding-left: 22px; }
    li { margin: 0 0 7px; padding-left: 3px; }
    .item-title { font-weight: 700; }
    .time { display: inline-block; min-width: 45px; color: #0A5E66; font-weight: 700; }
    .day p { margin: 3px 0 0; color: #5B6576; font-size: 9pt; }
    table { width: 100%; margin: 8px 0 0; border-collapse: collapse; font-size: 8.8pt; }
    th { padding: 8px 7px; color: #0A4F56; background: #EAF5F5; text-align: left; font-weight: 700; }
    td { padding: 7px; border-bottom: 1px solid #E6EBF0; vertical-align: top; }
    .number { text-align: right; white-space: nowrap; font-weight: 700; }
    .small { font-size: 8pt; }
    .check { width: 28px; text-align: center; font-size: 12pt; }
    .empty, .empty-text { padding: 12px; color: #697586; text-align: center; }
    .empty-text { background: #F7F9FB; border-radius: 8px; }
    .total { margin-top: 10px; text-align: right; font-size: 12pt; font-weight: 700; }
    .footer { margin-top: 24px; padding-top: 9px; border-top: 1px solid #E6EBF0; color: #697586; font-size: 8pt; }
    .page-break { break-before: page; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    @media screen {
      body { max-width: 820px; margin: 28px auto; padding: 0 22px; }
      .cover { box-shadow: 0 8px 24px rgba(10,79,86,.12); }
    }
    @media print {
      body { max-width: none; margin: 0; padding: 0; }
      .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      th, .summary-card { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .page-break { break-before: page; }
    }
  </style>
</head>
<body>
  <header class="cover">
    <div class="brand">SmartTravel</div>
    <h1>${escapeHtml(trip.title)}</h1>
    <p class="subtitle">${escapeHtml(formatDateRange(trip.start_date, trip.end_date))}</p>
    ${trip.destination ? `<p class="destination">${escapeHtml(trip.destination)}</p>` : ''}
    <div class="meta">
      <span>${members.length} ${members.length === 1 ? 'участник' : 'участников'}</span>
      <span>Документ от ${escapeHtml(formatDate(new Date().toISOString().slice(0, 10)) )}</span>
    </div>
  </header>

  <section class="section">
    <h2 class="section-title">Участники поездки</h2>
    <ul class="members">${memberRows || '<li>Участники не добавлены</li>'}</ul>
  </section>

  <section class="section">
    <h2 class="section-title">Маршрут</h2>
    ${routeHtml}
  </section>

  <section class="section page-break">
    <h2 class="section-title">Общий чеклист</h2>
    ${table(['', 'Задача', 'Ответственный', 'Статус'], sharedRows)}
  </section>

  <section class="section">
    <h2 class="section-title">Личный чеклист · ${escapeHtml(currentUserName)}</h2>
    ${table(['', 'Задача', 'Ответственный', 'Статус'], personalRows)}
    <p class="muted">Личный список сформирован для текущего пользователя.</p>
  </section>

  <section class="section page-break">
    <h2 class="section-title">Расходы</h2>
    ${table(['Дата', 'Описание и плательщик', 'Сумма', 'Распределение'], expenseRows)}
    <p class="total">Всего потрачено: ${escapeHtml(formatCents(totalExpenses))}</p>
  </section>

  <section class="section">
    <h2 class="section-title">Взаиморасчёты</h2>
    ${table(['Кто переводит', 'Кому', 'Сумма'], settlementRows)}
    <p class="muted">Расчёт построен по фактическим оплатам и долям участников, указанным в расходах.</p>
  </section>

  <section class="section">
    <h2 class="section-title">Важные даты и напоминания</h2>
    ${table(['Дата', 'Что нужно сделать', 'Напоминание'], deadlineRows)}
  </section>

  <footer class="footer">
    SmartTravel · План поездки сформирован из актуальных данных приложения.
  </footer>
</body>
</html>`
}

export function TripPdfExportButton({ trip, members }: TripPdfExportButtonProps) {
  const currentUser = useSession((state) => state.user)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  async function handleExport() {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setError('Разрешите всплывающие окна для SmartTravel и повторите экспорт.')
      return
    }

    printWindow.document.open()
    printWindow.document.write(`
      <!doctype html>
      <html lang="ru">
        <head><meta charset="utf-8"><title>Подготовка PDF</title></head>
        <body style="font:16px Arial,sans-serif;padding:32px;color:#1B2433">
          Подготавливаем PDF поездки «${escapeHtml(trip.title)}»…
        </body>
      </html>
    `)
    printWindow.document.close()

    setExporting(true)
    setError('')

    try {
      const [itinerary, sharedChecklist, personalChecklist, expenses, deadlines] =
        await Promise.all([
          itineraryApi.getList(trip.id),
          checklistApi.getList(trip.id, 'shared'),
          checklistApi.getList(trip.id, 'personal'),
          expensesApi.getList(trip.id),
          datesApi.getDeadlines(trip.id),
        ])

      const html = buildPdfHtml({
        trip,
        members,
        itinerary,
        sharedChecklist,
        personalChecklist,
        expenses,
        deadlines,
        currentUserName: currentUser?.nickname ?? 'Участник',
      })

      if (printWindow.closed) return
      printWindow.document.open()
      printWindow.document.write(html)
      printWindow.document.close()

      window.setTimeout(() => {
        if (printWindow.closed) return
        printWindow.focus()
        printWindow.print()
      }, 400)
    } catch {
      if (!printWindow.closed) printWindow.close()
      setError('Не удалось подготовить документ. Проверьте соединение и попробуйте ещё раз.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <Tooltip title="Сформировать документ и сохранить его как PDF">
        <span>
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<PictureAsPdfOutlinedIcon />}
            onClick={() => void handleExport()}
            disabled={exporting}
            sx={{ whiteSpace: 'nowrap' }}
          >
            {exporting ? 'Готовим PDF…' : 'Скачать PDF'}
          </Button>
        </span>
      </Tooltip>
      <Snackbar open={Boolean(error)} autoHideDuration={5000} onClose={() => setError('')}>
        <Alert severity="error" onClose={() => setError('')} sx={{ width: '100%' }}>
          {error}
        </Alert>
      </Snackbar>
    </>
  )
}
