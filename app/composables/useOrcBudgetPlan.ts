export interface BudgetOption {
  id: string
  name: string
}

export type RebalanceStrategy = 'new_month' | 'next_month' | 'last_month' | 'distribute'
export type TxDirection = 'outflow' | 'inflow'
export type PropagationMode = 'none' | 'forever' | 'count'
export type CategoryKind = 'fixed' | 'variable' | 'goal'

export interface CategoryGroupRecord {
  id: string
  budget_id: string
  name: string
  sort_order: number
}

export interface CategoryRecord {
  id: string
  budget_id: string
  group_id: string
  name: string
  icon?: string | null
  kind: CategoryKind
  sort_order: number
  is_hidden: boolean
  rollover_available?: boolean
  linked_credit_card_account_id?: string | null
}

export interface MonthCategoryRow {
  category_id: string
  category_name: string
  category_icon?: string | null
  linked_credit_card_account_id: string | null
  group_id: string
  group_name: string
  is_internal: boolean
  group_sort: number
  cat_sort: number
  rollover_available: boolean
  planned: number
  assigned: number
  activity_month: number
  available: number
  goal_shortfall: number
  goal_id?: string | null
}

function normalizeCategoryIcon(icon?: string | null): string | null {
  const trimmed = (icon ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

export function useOrcBudgetPlan() {
  const supabase = useSupabaseClient()
  const {
    listMyBudgets,
    ensureDefaultBudget,
    fetchMonthSummary,
    setAllocation,
    coverSameMonth,
    fetchExportSnapshot,
  } = useOrcBudget()
  const { notifyStatus, notifyError } = useOrcSnackbar()
  const { settings, cycleKeyToMonthIso, shiftMonthIso } = useOrcCycleSettings()
  const ledgerVersion = useState<number>('orc-ledger-version', () => 0)

  const budgetId = ref('')
  const budgets = ref<BudgetOption[]>([])
  const month = ref('2026-12-01')
  const readyToAssign = ref(0)
  const groups = ref<CategoryGroupRecord[]>([])
  const categories = ref<CategoryRecord[]>([])
  const monthRows = ref<MonthCategoryRow[]>([])
  const snapshotOutput = ref('')
  const loading = ref(false)
  const persistingOrder = ref(false)

  const currentBudgetMonthIso = computed(() => {
    const now = new Date()
    const year = now.getFullYear()
    const month1To12 = now.getMonth() + 1
    const day = now.getDate()

    // Se já passou do dia de virada do ciclo, o orçamento ativo já é o mês seguinte
    if (day >= settings.value.monthRolloverDay) {
      const nextDate = new Date(year, month1To12, 1)
      return cycleKeyToMonthIso(nextDate.getFullYear(), nextDate.getMonth() + 1)
    }

    return cycleKeyToMonthIso(year, month1To12)
  })

  async function goToCurrentMonth() {
    month.value = currentBudgetMonthIso.value
    await loadMonthAndStructure()
  }

  const monthRowByCategoryId = computed(() => {
    const map = new Map<string, MonthCategoryRow>()
    for (const row of monthRows.value) {
      map.set(String(row.category_id), row)
    }
    return map
  })

  const categoriesByGroup = computed(() => {
    const grouped = new Map<string, CategoryRecord[]>()
    for (const group of groups.value) {
      grouped.set(group.id, [])
    }
    const sorted = [...categories.value].sort((a, b) => a.sort_order - b.sort_order)
    for (const cat of sorted) {
      const bucket = grouped.get(cat.group_id)
      if (bucket) {
        bucket.push(cat)
      } else {
        grouped.set(cat.group_id, [cat])
      }
    }
    return grouped
  })

  function getValidBudgetId(): string | null {
    const clean = budgetId.value.trim()
    if (!clean) {
      notifyError('Nenhum orçamento ativo disponível.')
      return null
    }
    return clean
  }

  function bumpLedgerVersion() {
    ledgerVersion.value += 1
  }

  const VALID_CATEGORY_KINDS = new Set<CategoryKind>(['fixed', 'variable', 'goal'])

  function normalizeCategoryKind(raw: unknown): CategoryKind {
    return typeof raw === 'string' && VALID_CATEGORY_KINDS.has(raw as CategoryKind)
      ? (raw as CategoryKind)
      : 'variable'
  }

  async function loadGroupsAndCategories(cleanBudgetId: string) {
    const [{ data: groupData, error: groupErr }, { data: catData, error: catErr }] =
      await Promise.all([
        supabase
          .from('category_groups')
          .select('*')
          .eq('budget_id', cleanBudgetId)
          .order('sort_order', { ascending: true }),
        supabase
          .from('categories')
          .select('*')
          .eq('budget_id', cleanBudgetId)
          .order('sort_order', { ascending: true }),
      ])
    if (groupErr) throw groupErr
    if (catErr) throw catErr

    groups.value = (groupData ?? []).map((g: any) => ({
      id: String(g.id),
      budget_id: String(g.budget_id),
      name: String(g.name),
      sort_order: Number(g.sort_order ?? 0),
    }))

    categories.value = (catData ?? []).map((c: any) => ({
      id: String(c.id),
      budget_id: String(c.budget_id),
      group_id: String(c.group_id),
      name: String(c.name),
      icon: normalizeCategoryIcon(c.icon),
      sort_order: Number(c.sort_order ?? 0),
      is_hidden: Boolean(c.is_hidden),
      rollover_available: Boolean(c.rollover_available),
      kind: normalizeCategoryKind(c.kind),
    }))
  }

  async function loadMonthAndStructure() {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return

    loading.value = true
    try {
      await loadGroupsAndCategories(cleanBudgetId)
      const rolloverDay = settings.value.monthRolloverDay
      const data = (await (fetchMonthSummary as any)(
        cleanBudgetId,
        month.value,
        rolloverDay,
      )) as Record<string, any> | null
      readyToAssign.value = Number(data?.ready_to_assign ?? 0)
      monthRows.value = Array.isArray(data?.categories) ? data.categories : []
    } catch (err: any) {
      notifyError(err?.message ?? 'Erro ao carregar orçamento do mês.')
    } finally {
      loading.value = false
    }
  }

  async function initBudgetContext() {
    loading.value = true
    try {
      const items = await listMyBudgets()
      let options: BudgetOption[] = items.map((b: any) => ({
        id: String(b.id),
        name: String(b.name),
      }))

      const first = options[0]
      let createdNotice = false
      if (!first) {
        const created = await ensureDefaultBudget('Meu orçamento')
        options = [{ id: String(created.id), name: String(created.name) }]
        budgetId.value = String(created.id)
        createdNotice = true
      } else {
        budgetId.value = first.id
      }

      budgets.value = options
      await loadMonthAndStructure()
      if (createdNotice) {
        notifyStatus('Orçamento inicial criado automaticamente.')
      }
    } catch (err: any) {
      notifyError(err?.message ?? 'Erro ao inicializar orçamento.')
    } finally {
      loading.value = false
    }
  }

  // --- CRUD de Grupos ---
  async function createGroup(name: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    const nextOrder = groups.value.length
    const { error } = await supabase.from('category_groups').insert({
      budget_id: cleanBudgetId,
      name: name.trim(),
      sort_order: nextOrder,
    })
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Grupo criado.')
    return true
  }

  async function updateGroup(id: string, name: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || !id) return false
    const { error } = await supabase
      .from('category_groups')
      .update({ name: name.trim() })
      .eq('id', id)
      .eq('budget_id', cleanBudgetId)
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Grupo atualizado.')
    return true
  }

  async function deleteGroup(id: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || !id) return false
    const { error } = await supabase
      .from('category_groups')
      .delete()
      .eq('id', id)
      .eq('budget_id', cleanBudgetId)
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Grupo excluído.')
    return true
  }

  // --- CRUD de Categorias ---
  async function createCategory(
    groupId: string,
    name: string,
    rolloverAvailable = false,
    kind: CategoryKind = 'variable',
    icon?: string | null,
  ) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || !groupId) return false
    const siblings = categoriesByGroup.value.get(groupId) ?? []
    const normalizedIcon = normalizeCategoryIcon(icon)

    const { error } = await (supabase as any).from('categories').insert({
      budget_id: cleanBudgetId,
      group_id: groupId,
      name: name.trim(),
      icon: normalizedIcon,
      sort_order: siblings.length,
      rollover_available: rolloverAvailable,
      kind,
    })
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Categoria criada.')
    return true
  }

  async function updateCategory(
    categoryId: string,
    groupId: string,
    name: string,
    rolloverAvailable: boolean,
    kind: CategoryKind,
    icon?: string | null,
  ) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false

    const normalizedIcon = normalizeCategoryIcon(icon)

    const { error } = await (supabase as any)
      .from('categories')
      .update({
        group_id: groupId,
        name: name.trim(),
        rollover_available: rolloverAvailable,
        kind,
        icon: normalizedIcon,
      })
      .eq('id', categoryId)
      .eq('budget_id', cleanBudgetId)

    if (error) throw error

    categories.value = categories.value.map((cat) =>
      cat.id === categoryId
        ? {
            ...cat,
            group_id: groupId,
            name: name.trim(),
            rollover_available: rolloverAvailable,
            kind,
            icon: normalizedIcon,
          }
        : cat,
    )

    return true
  }

  async function deleteCategory(id: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || !id) return false
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('budget_id', cleanBudgetId)
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Categoria excluída.')
    return true
  }

  // --- Drag and Drop (grupos e categorias entre grupos) ---
  async function reorderGroups(sourceGroupId: string, targetGroupId: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || sourceGroupId === targetGroupId) return

    const list = [...groups.value]
    const fromIdx = list.findIndex((g) => g.id === sourceGroupId)
    const toIdx = list.findIndex((g) => g.id === targetGroupId)
    if (fromIdx === -1 || toIdx === -1) return

    const [moved] = list.splice(fromIdx, 1)
    if (!moved) return
    list.splice(toIdx, 0, moved)

    const updated = list.map((g, idx) => ({ ...g, sort_order: idx }))
    groups.value = updated

    persistingOrder.value = true
    try {
      await Promise.all(
        updated.map((g) =>
          supabase
            .from('category_groups')
            .update({ sort_order: g.sort_order })
            .eq('id', g.id)
            .eq('budget_id', cleanBudgetId),
        ),
      )
      notifyStatus('Ordem dos grupos salva.')
    } catch (err: any) {
      notifyError(err?.message ?? 'Erro ao reordenar grupos.')
      await loadMonthAndStructure()
    } finally {
      persistingOrder.value = false
    }
  }

  async function moveCategory(
    sourceCategoryId: string,
    targetGroupId: string,
    targetCategoryId?: string,
  ) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || sourceCategoryId === targetCategoryId) return

    const sourceCat = categories.value.find((c) => c.id === sourceCategoryId)
    if (!sourceCat) return

    const previousGroupId = sourceCat.group_id
    const byGroup = new Map<string, CategoryRecord[]>()
    for (const g of groups.value) {
      byGroup.set(g.id, [])
    }
    for (const c of [...categories.value].sort((a, b) => a.sort_order - b.sort_order)) {
      if (c.id === sourceCategoryId) continue
      const list = byGroup.get(c.group_id) ?? []
      list.push({ ...c })
      byGroup.set(c.group_id, list)
    }

    const destList = byGroup.get(targetGroupId) ?? []
    const movedCopy: CategoryRecord = { ...sourceCat, group_id: targetGroupId }

    if (targetCategoryId) {
      const insertIdx = destList.findIndex((c) => c.id === targetCategoryId)
      if (insertIdx === -1) {
        destList.push(movedCopy)
      } else {
        destList.splice(insertIdx, 0, movedCopy)
      }
    } else {
      destList.push(movedCopy)
    }
    byGroup.set(targetGroupId, destList)

    const affectedGroupIds = new Set<string>([previousGroupId, targetGroupId])
    const updates: Array<{ id: string; group_id: string; sort_order: number }> = []
    const nextAll: CategoryRecord[] = []

    for (const [gid, list] of byGroup.entries()) {
      list.forEach((item, idx) => {
        const nextItem = { ...item, group_id: gid, sort_order: idx }
        nextAll.push(nextItem)
        if (affectedGroupIds.has(gid)) {
          updates.push({
            id: nextItem.id,
            group_id: nextItem.group_id,
            sort_order: nextItem.sort_order,
          })
        }
      })
    }

    categories.value = nextAll

    persistingOrder.value = true
    try {
      await Promise.all(
        updates.map((u) =>
          supabase
            .from('categories')
            .update({ group_id: u.group_id, sort_order: u.sort_order })
            .eq('id', u.id)
            .eq('budget_id', cleanBudgetId),
        ),
      )
      await loadMonthAndStructure()
      notifyStatus(
        previousGroupId === targetGroupId
          ? 'Categoria reordenada.'
          : 'Categoria movida para outro grupo.',
      )
    } catch (err: any) {
      notifyError(err?.message ?? 'Erro ao mover categoria.')
      await loadMonthAndStructure()
    } finally {
      persistingOrder.value = false
    }
  }

  // --- Alocação, Déficit, Meta e Rebalanceamento ---
  async function saveAllocation(payload: {
    categoryId: string
    amountCents: number
    applyToFuture: boolean
  }) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    await setAllocation({
      budgetId: cleanBudgetId,
      categoryId: payload.categoryId,
      monthIso: month.value,
      amountCents: payload.amountCents,
      applyToFuture: payload.applyToFuture,
    })
    await loadMonthAndStructure()
    notifyStatus('Alocação salva.')
    return true
  }

  async function submitCoverSameMonth(payload: {
    fromCategoryId: string
    toCategoryId: string
    amountCents: number
  }) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    await coverSameMonth({
      budgetId: cleanBudgetId,
      fromCategoryId: payload.fromCategoryId,
      toCategoryId: payload.toCategoryId,
      monthIso: month.value,
      amountCents: payload.amountCents,
    })
    await loadMonthAndStructure()
    notifyStatus('Cobertura aplicada no mesmo mês.')
    return true
  }

  async function createGoalPlan(payload: {
    categoryId: string
    targetAmountCents: number
    months: number
  }) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    const { error } = await supabase.rpc('create_goal_plan', {
      p_budget_id: cleanBudgetId,
      p_category_id: payload.categoryId,
      p_target_amount: payload.targetAmountCents,
      p_start_month: month.value,
      p_months: payload.months,
    })
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Plano de meta criado.')
    return true
  }

  async function rebalanceGoal(payload: {
    goalId: string
    shortfallCents: number
    strategy: RebalanceStrategy
  }) {
    const { error } = await supabase.rpc('rebalance_goal_shortfall', {
      p_goal_id: payload.goalId.trim(),
      p_from_month: month.value,
      p_shortfall: payload.shortfallCents,
      p_strategy: payload.strategy,
    })
    if (error) throw error
    await loadMonthAndStructure()
    notifyStatus('Meta rebalanceada.')
    return true
  }

  async function exportSnapshot() {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return
    loading.value = true
    try {
      const snap = await fetchExportSnapshot(cleanBudgetId)
      snapshotOutput.value = JSON.stringify(snap, null, 2)
      notifyStatus('Snapshot JSON gerado.')
    } catch (err: any) {
      notifyError(err?.message ?? 'Erro ao exportar snapshot.')
    } finally {
      loading.value = false
    }
  }

  async function adjustCategoryGoalToActivity(categoryId: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    const row = monthRowByCategoryId.value.get(categoryId)
    const spentCents = Math.abs(Number(row?.activity_month ?? 0))

    await setAllocation({
      budgetId: cleanBudgetId,
      categoryId,
      monthIso: month.value,
      amountCents: spentCents,
      applyToFuture: false,
    })
    await loadMonthAndStructure()
    notifyStatus('Meta ajustada ao movimentado; excedente devolvido.')
    return true
  }

  async function adjustGroupGoalsToActivity(groupId: string) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false
    const groupCats = categoriesByGroup.value.get(groupId) ?? []
    for (const cat of groupCats) {
      const row = monthRowByCategoryId.value.get(cat.id)
      const spentCents = Math.abs(Number(row?.activity_month ?? 0))
      await setAllocation({
        budgetId: cleanBudgetId,
        categoryId: cat.id,
        monthIso: month.value,
        amountCents: spentCents,
        applyToFuture: false,
      })
    }
    await loadMonthAndStructure()
    notifyStatus('Metas do grupo ajustadas ao movimentado.')
    return true
  }

  async function createQuickTransaction(payload: {
    accountId: string
    categoryId: string
    date: string
    effectiveDate?: string | null
    payee: string
    amountCents: number
    status: 'uncleared' | 'cleared' | 'reconciled'
  }): Promise<string | null> {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return null
    const insertPayload: Record<string, any> = {
      budget_id: cleanBudgetId,
      account_id: payload.accountId,
      category_id: payload.categoryId || null,
      client_generated_id: crypto.randomUUID(),
      date: payload.date,
      payee: payload.payee.trim() || null,
      amount: payload.amountCents,
      status: payload.status,
      is_split: false,
    }
    if (payload.effectiveDate !== undefined) {
      insertPayload.effective_date = payload.effectiveDate || null
    }
    const { data, error } = await (supabase as any)
      .from('transactions')
      .insert(insertPayload)
      .select('id')
      .single()
    if (error) throw error
    bumpLedgerVersion()
    await loadMonthAndStructure()
    notifyStatus('Movimento lançado.')
    return data?.id ? String(data.id) : null
  }

  async function resolveGoalIdForCategory(categoryId: string): Promise<string> {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId || !categoryId) return ''

    const fromSummary = monthRowByCategoryId.value.get(categoryId)?.goal_id
    if (fromSummary) return String(fromSummary)

    const { data, error } = await (supabase as any)
      .from('category_goals')
      .select('id')
      .eq('budget_id', cleanBudgetId)
      .eq('category_id', categoryId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) return ''
    return data?.id ? String(data.id) : ''
  }

  async function saveAllocationWithMode(payload: {
    categoryId: string
    amountCents: number
    mode: PropagationMode
    monthsCount?: number
  }) {
    const cleanBudgetId = getValidBudgetId()
    if (!cleanBudgetId) return false

    if (payload.mode === 'forever') {
      const { data: existing, error: lookupError } = await (supabase as any)
        .from('category_recurring_allocations')
        .select('id')
        .eq('budget_id', cleanBudgetId)
        .eq('category_id', payload.categoryId)
        .eq('is_active', true)
        .order('effective_from', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (lookupError) throw lookupError

      if (existing?.id) {
        const { error: updateError } = await (supabase as any)
          .from('category_recurring_allocations')
          .update({
            effective_from: month.value,
            ends_at: null,
            amount: payload.amountCents,
            is_active: true,
          })
          .eq('id', existing.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await (supabase as any)
          .from('category_recurring_allocations')
          .insert({
            budget_id: cleanBudgetId,
            category_id: payload.categoryId,
            effective_from: month.value,
            ends_at: null,
            amount: payload.amountCents,
            is_active: true,
          })
        if (insertError) throw insertError
      }

      await setAllocation({
        budgetId: cleanBudgetId,
        categoryId: payload.categoryId,
        monthIso: month.value,
        amountCents: payload.amountCents,
        applyToFuture: false,
      })

      await loadMonthAndStructure()
      notifyStatus('Alocação definida como recorrente (indefinida).')
      return true
    }

    const count = payload.mode === 'count' ? Math.max(1, payload.monthsCount ?? 6) : 1
    for (let i = 0; i < count; i += 1) {
      const targetMonth = shiftMonthIso(month.value, i)
      await setAllocation({
        budgetId: cleanBudgetId,
        categoryId: payload.categoryId,
        monthIso: targetMonth,
        amountCents: payload.amountCents,
        applyToFuture: false,
      })
    }

    await loadMonthAndStructure()
    notifyStatus(
      count > 1 ? 'Alocação propagada para os meses selecionados.' : 'Alocação salva.',
    )
    return true
  }

  watch(ledgerVersion, (next, prev) => {
    if (next !== prev && budgetId.value.trim()) {
      void loadMonthAndStructure()
    }
  })

  return {
    budgetId,
    budgets,
    month,
    readyToAssign,
    groups,
    categories,
    monthRows,
    monthRowByCategoryId,
    categoriesByGroup,
    snapshotOutput,
    loading,
    persistingOrder,
    getValidBudgetId,
    initBudgetContext,
    loadMonthAndStructure,
    createGroup,
    updateGroup,
    deleteGroup,
    createCategory,
    updateCategory,
    deleteCategory,
    reorderGroups,
    moveCategory,
    saveAllocation,
    submitCoverSameMonth,
    createGoalPlan,
    rebalanceGoal,
    exportSnapshot,
    adjustCategoryGoalToActivity,
    adjustGroupGoalsToActivity,
    createQuickTransaction,
    resolveGoalIdForCategory,
    saveAllocationWithMode,
    goToCurrentMonth,
    normalizeCategoryIcon,
  }
}