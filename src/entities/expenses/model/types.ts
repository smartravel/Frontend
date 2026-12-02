export type MoneyValue = number | string

export type ExpenseShare = {
  user_id: string
  share_amount: MoneyValue
}

export type Expense = {
  id: string
  trip_id?: string
  title: string
  amount: MoneyValue
  paid_by: string
  spent_at: string
  created_by: string
  created_at: string
  updated_at: string
  shares: ExpenseShare[]
}

export type ExpenseShareInput = {
  user_id: string
  share_amount: number
}

export type CreateExpenseRequest = {
  title: string
  amount: number
  paid_by: string
  spent_at: string
  shares: ExpenseShareInput[]
}

export type UpdateExpenseRequest = Partial<CreateExpenseRequest>
