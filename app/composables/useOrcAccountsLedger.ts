export type AccountType = 'checking' | 'savings' | 'credit_card' | 'cash' | 'investment'
export type TxStatus = 'uncleared' | 'cleared' | 'reconciled'

export interface AccountRecord {
  id: string
  budget_id?: string
  name: string
  type: AccountType
  opening_balance: number
  current_balance?: number
  is_on_budget: boolean
  sort_order?: number
}

export interface TransactionRecord {
  id: string
  budget_id?: string
  transaction_id?: string
  account_id: string
  category_id: string | null
  date: string
  payee: string | null
  memo: string | null
  amount: number
  status: TxStatus
  is_transfer?: boolean
  transfer_account_id?: string | null
  paired_transaction_id?: string | null
}

export interface TransactionSnapshot {
  id?: string
  budget_id: string
  account_id: string
  category_id?: string | null
  date: string
  effective_date?: string | null
  payee?: string | null
  memo?: string | null
  amount: number
  status?: TxStatus
}

export interface TransactionInsertPayload extends TransactionSnapshot {
  is_transfer?: boolean
  transfer_account_id?: string | null
  paired_transaction_id?: string | null
}

export interface AccountMutationInput {
  name: string
  type: AccountType
  openingBalanceCents: number
  isOnBudget: boolean
}

export interface AccountBalanceSummary {
  opening: number
  current: number
  cleared: number
}

export function useOrcAccountsLedger() {
  const supabase = useSupabaseClient()

  const activeBudgetId = useState<string | null>('orc-active-budget-id', () => null)
  const accounts = useState<AccountRecord[]>('orc-ledger-accounts', () => [])
  const transactions = useState<TransactionRecord[]>('orc-ledger-transactions', () => [])
  const loadingAccounts = useState<boolean>('orc-ledger-loading-accounts', () => false)
  const loadingTransactions = useState<boolean>('orc-ledger-loading-transactions', () => false)
  const ledgerVersion = useState<number>('orc-ledger-version', () => 0)

  const loading = computed(() => loadingAccounts.value || loadingTransactions.value)

  function bumpLedgerVersion() {
    ledgerVersion.value += 1
  }

  function getValidBudgetId(): string | null {
    if (activeBudgetId.value) return activeBudgetId.value
    const fromAccount = accounts.value.find((acc) => acc.budget_id)?.budget_id ?? null
    activeBudgetId.value = fromAccount
    return fromAccount
  }

  function resolveBudgetIdForAccount(accountId: string, fallbackBudgetId?: string): string {
    if (fallbackBudgetId) return fallbackBudgetId
    const found = accounts.value.find((acc) => acc.id === accountId)
    if (found?.budget_id) return found.budget_id
    const active = getValidBudgetId()
    if (active) return active
    throw new Error('Não foi possível identificar o orçamento (budget_id) da conta selecionada.')
  }

  function getTodayIso(): string {
    return new Date().toISOString().slice(0, 10)
  }

  function getBalanceForAccount(
    acc: AccountRecord,
    options?: { asOfDate?: string; includeFuture?: boolean },
  ): AccountBalanceSummary & { projected: number } {
    const opening = Number(acc.opening_balance ?? 0)
    const cutoff = options?.asOfDate ?? getTodayIso()
    const accTxs = transactions.value.filter((tx) => tx.account_id === acc.id)
  
    const realizedTxs = options?.includeFuture
      ? accTxs
      : accTxs.filter((tx) => String(tx.date ?? '') <= cutoff)
  
    const realizedSum = realizedTxs.reduce((sum, tx) => sum + Number(tx.amount ?? 0), 0)
    const totalSum = accTxs.reduce((sum, tx) => sum + Number(tx.amount ?? 0), 0)
  
    const clearedSum = realizedTxs
      .filter((tx) => tx.status === 'cleared' || tx.status === 'reconciled')
      .reduce((sum, tx) => sum + Number(tx.amount ?? 0), 0)
  
    return {
      opening,
      current: opening + realizedSum,
      cleared: opening + clearedSum,
      projected: opening + totalSum,
    }
  }

  async function insertTransactionRow(row: TransactionInsertPayload): Promise<{ id: string }> {
    const { data, error } = await supabase
      .from('transactions')
      .insert(row as never)
      .select('id')
      .single()

    if (error) throw error
    return { id: String((data as { id: string }).id) }
  }

  async function updateTransactionRow(
    id: string,
    patch: Partial<TransactionInsertPayload>,
  ): Promise<void> {
    const { error } = await supabase
      .from('transactions')
      .update(patch as never)
      .eq('id', id)

    if (error) throw error
  }

  async function loadAccounts() {
    loadingAccounts.value = true
    try {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true })

      if (error) throw error
      accounts.value = (data ?? []) as AccountRecord[]
    } finally {
      loadingAccounts.value = false
    }
  }

  async function loadTransactions(accountId?: string) {
    loadingTransactions.value = true
    try {
      let query = supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })

      if (accountId) {
        query = query.eq('account_id', accountId)
      }

      const { data, error } = await query
      if (error) throw error
      transactions.value = (data ?? []) as TransactionRecord[]
    } finally {
      loadingTransactions.value = false
    }
  }

  async function refreshLedger(accountId?: string) {
    await Promise.all([loadAccounts(), loadTransactions(accountId)])
    bumpLedgerVersion()
  }

  async function loadAccountsAndTransactions(
    onLoaded?: (firstId: string, secondId: string) => void,
  ) {
    await refreshLedger()
    const firstId = accounts.value[0]?.id ? String(accounts.value[0].id) : ''
    const secondId = accounts.value[1]?.id ? String(accounts.value[1].id) : firstId
    if (firstId) onLoaded?.(firstId, secondId)
  }

  async function initBudgetContext(onLoaded?: (firstId: string, secondId: string) => void) {
    const { data: budgetRow, error } = await supabase
      .from('budgets')
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (!error && budgetRow && 'id' in budgetRow) {
      activeBudgetId.value = String((budgetRow as { id: string }).id)
    }

    await loadAccountsAndTransactions(onLoaded)
  }

  async function createAccount(input: AccountMutationInput): Promise<boolean> {
    const budgetId = getValidBudgetId()
    if (!budgetId) throw new Error('Orçamento ativo não encontrado.')

    const name = input.name.trim()
    if (!name) throw new Error('Informe o nome da conta.')

    const { error } = await supabase.from('accounts').insert({
      budget_id: budgetId,
      name,
      type: input.type,
      opening_balance: Number(input.openingBalanceCents ?? 0),
      is_on_budget: Boolean(input.isOnBudget),
      sort_order: accounts.value.length,
    } as never)

    if (error) throw error
    await refreshLedger()
    return true
  }

  async function updateAccount(id: string, input: AccountMutationInput): Promise<boolean> {
    const name = input.name.trim()
    if (!name) throw new Error('Informe o nome da conta.')

    const { error } = await supabase
      .from('accounts')
      .update({
        name,
        type: input.type,
        opening_balance: Number(input.openingBalanceCents ?? 0),
        is_on_budget: Boolean(input.isOnBudget),
      } as never)
      .eq('id', id)

    if (error) throw error
    await refreshLedger()
    return true
  }

  async function deleteAccount(id: string): Promise<boolean> {
    if (!id) return false
    const { error } = await supabase.from('accounts').delete().eq('id', id)
    if (error) throw error
    await refreshLedger()
    return true
  }

  async function createTransaction(payload: TransactionSnapshot): Promise<{ id: string }> {
    const budgetId = resolveBudgetIdForAccount(payload.account_id, payload.budget_id)
    const created = await insertTransactionRow({
      ...payload,
      budget_id: budgetId,
    })

    bumpLedgerVersion()
    return created
  }

  async function updateTransaction(
    id: string,
    payload: Partial<TransactionSnapshot>,
  ): Promise<void> {
    await updateTransactionRow(id, payload)
    bumpLedgerVersion()
  }

  async function deleteTransactions(ids: string[]): Promise<void> {
    const cleanIds = ids.filter(Boolean)
    if (cleanIds.length === 0) return

    const { error } = await supabase
      .from('transactions')
      .delete()
      .in('id', cleanIds)

    if (error) throw error
    bumpLedgerVersion()
  }

  async function createTransfer(params: {
    budgetId?: string
    fromAccountId: string
    toAccountId: string
    amountCents: number
    date: string
    memo?: string | null
  }): Promise<{ createdIds: string[] }> {
    const absAmount = Math.abs(params.amountCents)
    const memo = params.memo?.trim() || null
    const fromBudgetId = resolveBudgetIdForAccount(params.fromAccountId, params.budgetId)
    const toBudgetId = resolveBudgetIdForAccount(params.toAccountId, params.budgetId)

    const outRow = await insertTransactionRow({
      budget_id: fromBudgetId,
      account_id: params.fromAccountId,
      category_id: null,
      date: params.date,
      payee: 'Transferência enviada',
      memo,
      amount: -absAmount,
      status: 'cleared',
      is_transfer: true,
      transfer_account_id: params.toAccountId,
    })

    let inRow: { id: string }
    try {
      inRow = await insertTransactionRow({
        budget_id: toBudgetId,
        account_id: params.toAccountId,
        category_id: null,
        date: params.date,
        payee: 'Transferência recebida',
        memo,
        amount: absAmount,
        status: 'cleared',
        is_transfer: true,
        transfer_account_id: params.fromAccountId,
        paired_transaction_id: outRow.id,
      })
    } catch (inErr) {
      await deleteTransactions([outRow.id])
      throw inErr
    }

    await updateTransactionRow(outRow.id, { paired_transaction_id: inRow.id })

    bumpLedgerVersion()
    return { createdIds: [outRow.id, inRow.id] }
  }

  const totalOnBudgetBalance = computed(() =>
    accounts.value
      .filter((acc) => acc.is_on_budget)
      .reduce((sum, acc) => sum + getBalanceForAccount(acc).current, 0),
  )

  return {
    activeBudgetId,
    accounts,
    transactions,
    loadingAccounts,
    loadingTransactions,
    loading,
    ledgerVersion,
    totalOnBudgetBalance,
    getValidBudgetId,
    getBalanceForAccount,
    loadAccounts,
    loadTransactions,
    refreshLedger,
    loadAccountsAndTransactions,
    initBudgetContext,
    createAccount,
    updateAccount,
    deleteAccount,
    createTransaction,
    updateTransaction,
    deleteTransactions,
    createTransfer,
  }
}