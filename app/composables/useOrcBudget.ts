export type GoalRebalanceStrategy =
  | 'new_month'
  | 'next_month'
  | 'last_month'
  | 'distribute'

export interface OrcBudgetSummary {
  id: string
  name: string
  currency: string
  overspending_mode?: string
  created_at?: string
}

export interface OrcCategorySummary {
  category_id: string
  category_name: string
  category_icon?: string | null
  linked_credit_card_account_id: string | null
  group_id: string
  group_name: string
  is_internal: boolean
  group_sort: number
  cat_sort: number
  rollover_available?: boolean
  planned: number
  assigned: number
  activity_month: number
  available: number
  goal_shortfall: number
}

export interface OrcMonthSummary {
  month: string
  ready_to_assign: number
  categories: OrcCategorySummary[]
}

export function useOrcBudget() {
  const supabase = useSupabaseClient()
  const ledgerVersion = useState<number>('orc-ledger-version', () => 0)

  function bumpLedgerVersion() {
    ledgerVersion.value += 1
  }

  async function listMyBudgets() {
    const { data, error } = await supabase
      .from('budgets')
      .select('id, name, currency, overspending_mode, created_at')
      .order('created_at', { ascending: false })

    if (error) throw error
    return data ?? []
  }

  async function createBudget(name: string, currency = 'BRL'): Promise<OrcBudgetSummary> {
    const cleanName = name.trim()
    if (!cleanName) {
      throw new Error('Nome do orçamento é obrigatório.')
    }

    const { data, error } = await supabase.rpc('create_budget_with_owner', {
      p_name: cleanName,
      p_currency: currency.trim() || 'BRL',
    })

    if (error) throw error
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Resposta inválida ao criar orçamento.')
    }

    return data as unknown as OrcBudgetSummary
  }

  async function ensureDefaultBudget(
    defaultName = 'Meu orçamento',
    currency = 'BRL',
  ): Promise<OrcBudgetSummary> {
    const existing = await listMyBudgets()
    if (existing.length > 0) {
      return existing[0] as OrcBudgetSummary
    }

    return await createBudget(defaultName, currency)
  }

  async function fetchMonthSummary(
    budgetId: string,
    monthIso: string,
    rolloverDay = 1,
  ): Promise<OrcMonthSummary> {
    const normalizedRollover = Math.max(1, Math.min(31, Number(rolloverDay) || 1))
    const { data, error } = await supabase.rpc('get_budget_month_summary', {
      p_budget_id: budgetId,
      p_month: monthIso,
      p_rollover_day: normalizedRollover,
    })

    if (error) throw error
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Resumo mensal inválido retornado pelo Supabase.')
    }

    return data as unknown as OrcMonthSummary
  }

  async function setAllocation(params: {
    budgetId: string
    categoryId: string
    monthIso: string
    amountCents: number
    applyToFuture: boolean
  }) {
    const { error } = await supabase.rpc('set_category_allocation', {
      p_budget_id: params.budgetId,
      p_category_id: params.categoryId,
      p_month: params.monthIso,
      p_amount: params.amountCents,
      p_apply_to_future: params.applyToFuture,
    })

    if (error) throw error
    bumpLedgerVersion()
  }

  async function coverSameMonth(params: {
    budgetId: string
    fromCategoryId: string
    toCategoryId: string
    monthIso: string
    amountCents: number
  }) {
    const { error } = await supabase.rpc('cover_category_same_month', {
      p_budget_id: params.budgetId,
      p_from_category_id: params.fromCategoryId,
      p_to_category_id: params.toCategoryId,
      p_month: params.monthIso,
      p_amount: params.amountCents,
    })

    if (error) throw error
    bumpLedgerVersion()
  }

  async function createGoalPlan(params: {
    budgetId: string
    categoryId: string
    targetAmountCents: number
    startMonthIso: string
    months: number
  }) {
    const { data, error } = await supabase.rpc('create_goal_plan', {
      p_budget_id: params.budgetId,
      p_category_id: params.categoryId,
      p_target_amount: params.targetAmountCents,
      p_start_month: params.startMonthIso,
      p_months: params.months,
    })

    if (error) throw error
    return data as string
  }

  async function rebalanceGoalShortfall(params: {
    goalId: string
    fromMonthIso: string
    shortfallCents: number
    strategy: GoalRebalanceStrategy
  }) {
    const { error } = await supabase.rpc('rebalance_goal_shortfall', {
      p_goal_id: params.goalId,
      p_from_month: params.fromMonthIso,
      p_shortfall: params.shortfallCents,
      p_strategy: params.strategy,
    })

    if (error) throw error
  }

  async function createTransfer(params: {
    budgetId: string
    fromAccountId: string
    toAccountId: string
    amountCents: number
    dateIso: string
    memo?: string | null
    clientGeneratedId?: string | null
  }) {
    const { data, error } = await supabase.rpc('create_transfer', {
      p_budget_id: params.budgetId,
      p_from_account_id: params.fromAccountId,
      p_to_account_id: params.toAccountId,
      p_amount: params.amountCents,
      p_date: params.dateIso,
      p_memo: params.memo ?? undefined,
      p_client_generated_id: params.clientGeneratedId ?? undefined,
    })

    if (error) throw error
    bumpLedgerVersion()
    return data as string
  }

  async function fetchExportSnapshot(budgetId: string) {
    const { data, error } = await supabase.rpc('export_budget_snapshot', {
      p_budget_id: budgetId,
    })

    if (error) throw error
    return data
  }

  return {
    listMyBudgets,
    createBudget,
    ensureDefaultBudget,
    fetchMonthSummary,
    setAllocation,
    coverSameMonth,
    createGoalPlan,
    rebalanceGoalShortfall,
    createTransfer,
    fetchExportSnapshot,
  }
}