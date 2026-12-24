<script setup lang="ts">
useSeoMeta({
  title: 'Orçamento',
})

import { formatCentsInput, formatCentsToBrl } from '~/utils/currency'

import type OrcBudgetDialogs from '~/components/budget/OrcBudgetDialogs.vue'
import type { CategoryProgressView } from '~/components/budget/OrcBudgetGroupCard.vue'
import type {
  CategoryKind,
  PropagationMode,
  RebalanceStrategy,
  TxDirection,
} from '~/composables/useOrcBudgetPlan'

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

const MONTH_SHORT_NAMES = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
]

const {
  budgetId,
  month,
  readyToAssign,
  groups,
  categories,
  monthRowByCategoryId,
  categoriesByGroup,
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
  saveAllocationWithMode,
  adjustCategoryGoalToActivity,
  adjustGroupGoalsToActivity,
  createQuickTransaction,
  submitCoverSameMonth,
  createGoalPlan,
  rebalanceGoal,
  resolveGoalIdForCategory,
} = useOrcBudgetPlan()

const {
  loadSettings,
  cycleKeyToMonthIso,
  getCurrentCycleKey,
  isFutureCycle,
  shiftMonthIso,
} = useOrcCycleSettings()

const snackbar = useOrcSnackbar()
const {
  message: snackbarMessage,
  kind: snackbarKind,
  undoAction: snackbarUndoAction,
  clear: clearSnackbar,
  triggerUndo: triggerSnackbarUndo,
} = snackbar

const snackbarUndoLabel = computed(() => snackbarUndoAction.value?.label ?? '')
const snackbarUndoDisabled = computed(() => !snackbarUndoAction.value)

const { deleteTransactions } = useOrcAccountsLedger()
const supabase = useSupabaseClient()

const initialCycle = getCurrentCycleKey()
const selectedYear = ref(initialCycle.year)
const selectedMonth = ref(initialCycle.month)
const accounts = ref<Array<Record<string, any>>>([])
const dragPayload = ref<{ kind: 'group' | 'category'; id: string } | null>(null)
const dialogs = ref<InstanceType<typeof OrcBudgetDialogs> | null>(null)

// Estado do seletor customizado de mês/ano
const cycleTriggerRef = ref<HTMLButtonElement | null>(null)
const cyclePopoverRef = ref<HTMLDivElement | null>(null)
const cycleDialogRef = ref<HTMLDialogElement | null>(null)
const pickerOpen = ref(false)
const isMobilePicker = ref(false)
const draftYear = ref(initialCycle.year)
const draftMonth = ref(initialCycle.month)

// Menu "Mais ações" (mobile)
const moreActionsTriggerRef = ref<HTMLButtonElement | null>(null)
const moreActionsPopoverRef = ref<HTMLDivElement | null>(null)
const moreActionsOpen = ref(false)

const formattedCycleTrigger = computed(() => {
  const name = MONTH_NAMES[selectedMonth.value - 1] ?? ''
  return `${name} de ${selectedYear.value}`
})

const currentCycle = computed(() => getCurrentCycleKey())

const isCurrentCycle = computed(
  () =>
    selectedYear.value === currentCycle.value.year &&
    selectedMonth.value === currentCycle.value.month,
)

const isFutureSelectedCycle = computed(() =>
  isFutureCycle(selectedYear.value, selectedMonth.value),
)

const selectedCycleLabel = computed(() => {
  const m = String(selectedMonth.value).padStart(2, '0')
  return `${m}/${selectedYear.value}`
})

const readyToAssignState = computed(() => {
  if (readyToAssign.value > 0) return 'pending'
  if (readyToAssign.value < 0) return 'negative'
  return 'balanced'
})

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

// Persistência de grupos colapsados por orçamento
const COLLAPSED_GROUPS_STORAGE_PREFIX = 'orc:collapsed-groups:'
const collapsedGroupIds = ref<string[]>([])

function getCollapsedStorageKey() {
  const activeBudgetId = getValidBudgetId() || budgetId.value || 'default'
  return `${COLLAPSED_GROUPS_STORAGE_PREFIX}${activeBudgetId}`
}

function loadCollapsedGroups() {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(getCollapsedStorageKey())
    const parsed = raw ? JSON.parse(raw) : []
    collapsedGroupIds.value = Array.isArray(parsed)
      ? Array.from(new Set(parsed.map(String)))
      : []
  } catch {
    collapsedGroupIds.value = []
  }
}

function persistCollapsedGroups() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      getCollapsedStorageKey(),
      JSON.stringify(Array.from(new Set(collapsedGroupIds.value.map(String)))),
    )
  } catch {
    // Ignora falha de quota/privacidade do storage
  }
}

function toggleGroupCollapsed(groupId: string) {
  const id = String(groupId)
  if (collapsedGroupIds.value.includes(id)) {
    collapsedGroupIds.value = collapsedGroupIds.value.filter((item) => item !== id)
  } else {
    collapsedGroupIds.value = [...collapsedGroupIds.value, id]
  }
  persistCollapsedGroups()
}

watch(
  budgetId,
  (nextBudgetId) => {
    if (nextBudgetId) {
      loadCollapsedGroups()
    }
  },
  { immediate: true },
)

// Controle do seletor de ciclo (popover desktop / dialog mobile)
function syncMobileMedia() {
  if (typeof window === 'undefined') return
  isMobilePicker.value = window.matchMedia('(max-width: 720px)').matches
  if (!isMobilePicker.value) {
    moreActionsOpen.value = false
  }
}

function openCyclePicker() {
  closeMoreActions()
  draftYear.value = selectedYear.value
  draftMonth.value = selectedMonth.value
  pickerOpen.value = true

  if (isMobilePicker.value) {
    nextTick(() => {
      if (cycleDialogRef.value && !cycleDialogRef.value.open) {
        cycleDialogRef.value.showModal()
      }
    })
  }
}

function closeCyclePicker() {
  pickerOpen.value = false
  if (cycleDialogRef.value?.open) {
    cycleDialogRef.value.close()
  }
}

function toggleCyclePicker() {
  if (pickerOpen.value) {
    closeCyclePicker()
  } else {
    openCyclePicker()
  }
}

async function applyCyclePicker() {
  selectedYear.value = Math.min(2100, Math.max(2000, Number(draftYear.value) || selectedYear.value))
  selectedMonth.value = Math.min(12, Math.max(1, Number(draftMonth.value) || selectedMonth.value))
  closeCyclePicker()
  await loadCycle()
}

async function pickCurrentCycleFromModal() {
  closeCyclePicker()
  await goToCurrentCycle()
}

function onCycleDialogBackdropClick(e: MouseEvent) {
  if (e.target === cycleDialogRef.value) {
    closeCyclePicker()
  }
}

function toggleMoreActions() {
  closeCyclePicker()
  moreActionsOpen.value = !moreActionsOpen.value
}

function closeMoreActions() {
  moreActionsOpen.value = false
}

function triggerMoreAction(action: () => void) {
  closeMoreActions()
  action()
}

function handleOutsideClick(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return

  if (
    pickerOpen.value &&
    !isMobilePicker.value &&
    !cycleTriggerRef.value?.contains(target) &&
    !cyclePopoverRef.value?.contains(target)
  ) {
    closeCyclePicker()
  }

  if (
    moreActionsOpen.value &&
    !moreActionsTriggerRef.value?.contains(target) &&
    !moreActionsPopoverRef.value?.contains(target)
  ) {
    closeMoreActions()
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (pickerOpen.value) closeCyclePicker()
  if (moreActionsOpen.value) closeMoreActions()
}

// Erros de dialog
const groupDialogError = ref('')
const deleteGroupDialogError = ref('')
const categoryMetaDialogError = ref('')
const allocationDialogError = ref('')
const deleteCategoryDialogError = ref('')
const rebalanceDialogError = ref('')
const coverDialogError = ref('')
const quickTxDialogError = ref('')

// Formulários
const groupForm = reactive({ mode: 'create' as 'create' | 'edit', id: '', name: '' })
const deleteGroupState = reactive({ id: '', name: '' })

const categoryMetaForm = reactive({
  mode: 'create' as 'create' | 'edit',
  id: '',
  groupId: '',
  name: '',
  icon: '',
  kind: 'variable' as CategoryKind,
  strategyMode: 'allocation' as 'allocation' | 'goal',
  allocationCents: 0,
  allocationInput: '0,00',
  goalMode: 'months' as 'months' | 'monthly_amount',
  goalTargetCents: 0,
  goalTargetInput: '0,00',
  goalMonths: 10,
  goalMonthlyCents: 0,
  goalMonthlyInput: '0,00',
  propagationMode: 'none' as PropagationMode,
  futureMonthsCount: 6,
  rolloverAvailable: false,
})

const allocationForm = reactive({
  categoryId: '',
  categoryName: '',
  amountCents: 0,
  amountInput: '0,00',
  propagationMode: 'none' as PropagationMode,
  futureMonthsCount: 6,
})

const deleteCategoryState = reactive({ id: '', name: '' })

const effectiveGoalMonths = computed(() => {
  if (categoryMetaForm.goalMode === 'months') {
    return Math.max(1, Number(categoryMetaForm.goalMonths) || 1)
  }
  if (categoryMetaForm.goalTargetCents <= 0 || categoryMetaForm.goalMonthlyCents <= 0) {
    return 0
  }
  return Math.max(1, Math.ceil(categoryMetaForm.goalTargetCents / categoryMetaForm.goalMonthlyCents))
})

const rebalanceForm = reactive({
  categoryId: '',
  categoryName: '',
  goalId: '',
  shortfallCents: 0,
  shortfallInput: '0,00',
  strategy: 'new_month' as RebalanceStrategy,
})

const coverForm = reactive({
  fromCategoryId: '',
  toCategoryId: '',
  amountCents: 0,
  amountInput: '0,00',
})

const quickTxForm = reactive({
  accountId: '',
  categoryId: '',
  date: todayIso(),
  effectiveDate: todayIso(),
  payee: '',
  direction: 'outflow' as TxDirection,
  amountCents: 0,
  amountInput: '0,00',
  status: 'uncleared' as 'uncleared' | 'cleared' | 'reconciled',
  createTransfer: false,
  transferAccountId: '',
})

const selectedQuickTxCategory = computed(
  () => categories.value.find((c) => c.id === quickTxForm.categoryId) ?? null,
)

const transferDestinationAccounts = computed(() =>
  accounts.value.filter((a) => String(a.id) !== String(quickTxForm.accountId)),
)

const canSubmitGroup = computed(() => Boolean(groupForm.name.trim()))
const canSubmitCategoryMeta = computed(() => {
  if (!categoryMetaForm.name.trim() || !categoryMetaForm.groupId) return false
  if (categoryMetaForm.strategyMode === 'allocation') return true
  if (categoryMetaForm.goalTargetCents <= 0) return false
  return categoryMetaForm.goalMode === 'months'
    ? Number(categoryMetaForm.goalMonths) >= 1
    : categoryMetaForm.goalMonthlyCents > 0
})
const canSubmitRebalance = computed(
  () => Boolean(rebalanceForm.goalId.trim() && rebalanceForm.shortfallCents > 0),
)
const canSubmitCover = computed(
  () =>
    Boolean(
      coverForm.fromCategoryId &&
      coverForm.toCategoryId &&
      coverForm.fromCategoryId !== coverForm.toCategoryId &&
      coverForm.amountCents > 0,
    ),
)
const canSubmitQuickTx = computed(() => {
  if (!quickTxForm.accountId || !quickTxForm.date || quickTxForm.amountCents <= 0) return false
  if (
    selectedQuickTxCategory.value?.kind === 'goal' &&
    quickTxForm.createTransfer &&
    (!quickTxForm.transferAccountId || quickTxForm.transferAccountId === quickTxForm.accountId)
  ) {
    return false
  }
  return true
})

function getCategoryProgress(catId: string): CategoryProgressView {
  const cat = categories.value.find((c) => c.id === catId)
  const kind: CategoryKind = cat?.kind ?? 'variable'
  const row = monthRowByCategoryId.value.get(catId)
  const planned = Number(row?.planned ?? 0)
  const assigned = Number(row?.assigned ?? 0)
  const activity = Number(row?.activity_month ?? 0)
  const available = Number(row?.available ?? 0)
  const spent = activity < 0 ? Math.abs(activity) : 0

  if (kind === 'goal') {
    const goalTarget = Math.max(planned, assigned, 0)
    const contributed = activity < 0 ? Math.abs(activity) : activity > 0 ? activity : 0
    const percent =
      goalTarget > 0 ? Math.max(0, Math.min(100, Math.round((contributed / goalTarget) * 100))) : 0

    if (available < 0) {
      return {
        variant: 'over',
        allocatedPercent: 100,
        activityPercent: 0,
        label: `Passou ${formatCentsToBrl(Math.abs(available))} do orçamento`,
      }
    }
    if (goalTarget > 0 && contributed < goalTarget) {
      return {
        variant: 'goal-progress',
        allocatedPercent: percent,
        activityPercent: 0,
        label: `Guardou ${formatCentsToBrl(contributed)} de ${formatCentsToBrl(goalTarget)}`,
      }
    }
    if (goalTarget > 0) {
      return { variant: 'funded', allocatedPercent: 100, activityPercent: 0, label: 'Meta financiada' }
    }
    return { variant: 'idle', allocatedPercent: 0, activityPercent: 0, label: 'Sem meta neste mês' }
  }

  const referenceTotal = Math.max(assigned, spent)
  const allocatedPercent =
    referenceTotal > 0 ? Math.max(0, Math.min(100, Math.round((assigned / referenceTotal) * 100))) : 0
  const activityPercent =
    referenceTotal > 0 ? Math.max(0, Math.min(100, Math.round((spent / referenceTotal) * 100))) : 0

  if (available < 0) {
    return {
      variant: 'over',
      allocatedPercent: 100,
      activityPercent: 0,
      label: `Passou ${formatCentsToBrl(Math.abs(available))} do orçamento`,
    }
  }
  if (assigned > 0 && spent > 0 && available === 0) {
    return { variant: 'spent', allocatedPercent, activityPercent, label: 'Totalmente gasto' }
  }
  if (assigned > 0 && spent > 0) {
    return {
      variant: 'variable',
      allocatedPercent,
      activityPercent,
      label: `Gastou ${formatCentsToBrl(spent)} de ${formatCentsToBrl(assigned)}`,
    }
  }
  if (assigned > 0) {
    return { variant: 'funded', allocatedPercent: 100, activityPercent: 0, label: 'Alocado' }
  }
  return { variant: 'idle', allocatedPercent: 0, activityPercent: 0, label: 'Sem alocação neste mês' }
}

function applyAssignedToQuickTx() {
  const assigned = Math.abs(Number(monthRowByCategoryId.value.get(quickTxForm.categoryId)?.assigned ?? 0))
  quickTxForm.direction = 'outflow'
  quickTxForm.amountCents = assigned
  quickTxForm.amountInput = formatCentsInput(assigned, false)
}

async function shiftSelectedCycle(deltaMonths: number) {
  const nextIso = shiftMonthIso(cycleKeyToMonthIso(selectedYear.value, selectedMonth.value), deltaMonths)
  const [y, m] = nextIso.split('-').map(Number)
  selectedYear.value = y ?? selectedYear.value
  selectedMonth.value = m ?? selectedMonth.value
  await loadCycle()
}

async function goToCurrentCycle() {
  const active = getCurrentCycleKey()
  selectedYear.value = active.year
  selectedMonth.value = active.month
  await loadCycle()
}

async function loadCycle() {
  month.value = cycleKeyToMonthIso(selectedYear.value, selectedMonth.value)
  await loadMonthAndStructure()
  if (!budgetId.value) return
  const { data } = await supabase
    .from('accounts')
    .select('id, name, is_on_budget, opening_balance')
    .eq('budget_id', budgetId.value)
    .order('sort_order', { ascending: true })
  accounts.value = data ?? []
  if (accounts.value[0] && !quickTxForm.accountId) quickTxForm.accountId = String(accounts.value[0].id)
  const alt = accounts.value.find((a) => String(a.id) !== String(quickTxForm.accountId))
  if (alt && !quickTxForm.transferAccountId) quickTxForm.transferAccountId = String(alt.id)
}

// DnD
function parseDragPayload(e: DragEvent): { kind: 'group' | 'category'; id: string } | null {
  if (dragPayload.value) return dragPayload.value
  const raw = e.dataTransfer?.getData('text/plain') ?? ''
  const [kind, id] = raw.split(':')
  if ((kind === 'group' || kind === 'category') && id) {
    return { kind, id }
  }
  return null
}

function onGroupDragStart(groupId: string, e: DragEvent) {
  dragPayload.value = { kind: 'group', id: groupId }
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', `group:${groupId}`)
  }
}

function onCategoryDragStart(categoryId: string, e: DragEvent) {
  e.stopPropagation()
  dragPayload.value = { kind: 'category', id: categoryId }
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', `category:${categoryId}`)
  }
}

async function onGroupDrop(targetGroupId: string, e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  const p = parseDragPayload(e)
  dragPayload.value = null
  if (!p) return
  if (p.kind === 'group') await reorderGroups(p.id, targetGroupId)
  else await moveCategory(p.id, targetGroupId)
}

async function onCategoryDrop(targetGroupId: string, targetCategoryId: string, e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  const p = parseDragPayload(e)
  dragPayload.value = null
  if (!p || p.kind !== 'category') return
  await moveCategory(p.id, targetGroupId, targetCategoryId)
}

// Abertura de dialogs
function openCreateGroupDialog() {
  groupDialogError.value = ''
  if (!getValidBudgetId()) return
  Object.assign(groupForm, { mode: 'create', id: '', name: '' })
  dialogs.value?.openGroup()
}
function openEditGroupDialog(groupId: string, name: string) {
  groupDialogError.value = ''
  Object.assign(groupForm, { mode: 'edit', id: groupId, name })
  dialogs.value?.openGroup()
}
function openDeleteGroupDialog(groupId: string, name: string) {
  deleteGroupDialogError.value = ''
  Object.assign(deleteGroupState, { id: groupId, name })
  dialogs.value?.openDeleteGroup()
}
function openAllocationDialog(catId: string, name: string) {
  allocationDialogError.value = ''
  const row = monthRowByCategoryId.value.get(catId)
  const assigned = Number(row?.assigned ?? 0)
  Object.assign(allocationForm, {
    categoryId: catId,
    categoryName: name,
    amountCents: assigned,
    amountInput: formatCentsInput(assigned, true),
    propagationMode: 'none',
    futureMonthsCount: 6,
  })
  dialogs.value?.openAllocation()
}
function openCreateCategoryDialog(defaultGroupId?: string) {
  categoryMetaDialogError.value = ''
  if (!getValidBudgetId()) return
  Object.assign(categoryMetaForm, {
    mode: 'create',
    id: '',
    groupId: defaultGroupId ?? groups.value[0]?.id ?? '',
    name: '',
    icon: '',
    kind: 'variable',
    rolloverAvailable: false,
    strategyMode: 'allocation',
    allocationCents: 0,
    allocationInput: '0,00',
    propagationMode: 'none',
    futureMonthsCount: 6,
    goalMode: 'months',
    goalTargetCents: 0,
    goalTargetInput: '0,00',
    goalMonths: 10,
    goalMonthlyCents: 0,
    goalMonthlyInput: '0,00',
  })
  dialogs.value?.openCategoryMeta()
}
async function openEditCategoryAndMetaDialog(catId: string, groupId: string, name: string) {
  categoryMetaDialogError.value = ''
  const row = monthRowByCategoryId.value.get(catId)
  const cat = categories.value.find((c) => c.id === catId)
  const assigned = Number(row?.assigned ?? 0)
  Object.assign(categoryMetaForm, {
    mode: 'edit',
    id: catId,
    groupId,
    name,
    icon: (cat?.icon ?? row?.category_icon ?? '').trim(),
    kind: cat?.kind ?? 'variable',
    rolloverAvailable: Boolean(cat?.rollover_available),
    strategyMode: 'allocation',
    allocationCents: assigned,
    allocationInput: formatCentsInput(assigned, true),
    propagationMode: 'none',
    futureMonthsCount: 6,
    goalMode: 'months',
    goalTargetCents: 0,
    goalTargetInput: '0,00',
    goalMonths: 10,
    goalMonthlyCents: 0,
    goalMonthlyInput: '0,00',
  })

  const cleanBudgetId = getValidBudgetId()
  if (cleanBudgetId) {
    const [{ data: goalData, error: goalErr }, { data: recData }] = await Promise.all([
      (supabase as any).from('category_goals').select('*').eq('budget_id', cleanBudgetId).eq('category_id', catId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      (supabase as any).from('category_recurring_allocations').select('amount, ends_at, is_active').eq('budget_id', cleanBudgetId).eq('category_id', catId).eq('is_active', true).order('effective_from', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (goalErr) categoryMetaDialogError.value = `Não foi possível carregar a meta: ${goalErr.message}`
    else if (goalData) {
      const targetCents = Number(goalData.target_amount ?? goalData.target_amount_cents ?? 0)
      const monthsCount = Math.max(1, Number(goalData.total_months ?? goalData.months ?? goalData.duration_months ?? 10))
      const monthlyCents = targetCents > 0 ? Math.ceil(targetCents / monthsCount) : 0
      Object.assign(categoryMetaForm, {
        strategyMode: 'goal',
        goalTargetCents: targetCents,
        goalTargetInput: formatCentsInput(targetCents, false),
        goalMonths: monthsCount,
        goalMonthlyCents: monthlyCents,
        goalMonthlyInput: formatCentsInput(monthlyCents, false),
      })
    }
    if (recData && recData.ends_at == null) categoryMetaForm.propagationMode = 'forever'
  }
  dialogs.value?.openCategoryMeta()
}
function openDeleteCategoryDialog(catId: string, name: string) {
  deleteCategoryDialogError.value = ''
  Object.assign(deleteCategoryState, { id: catId, name })
  dialogs.value?.openDeleteCategory()
}
async function openRebalanceDialog(categoryId: string, categoryName: string) {
  rebalanceDialogError.value = ''
  const row = monthRowByCategoryId.value.get(categoryId)
  const shortfall = Math.abs(Number(row?.goal_shortfall ?? 0))
  const resolvedGoalId = row?.goal_id ? String(row.goal_id) : await resolveGoalIdForCategory(categoryId)
  Object.assign(rebalanceForm, {
    categoryId,
    categoryName,
    goalId: resolvedGoalId,
    shortfallCents: shortfall,
    shortfallInput: formatCentsInput(shortfall, false),
    strategy: 'new_month',
  })
  if (!resolvedGoalId) rebalanceDialogError.value = 'Esta categoria não possui meta vinculada para rebalancear.'
  dialogs.value?.openRebalance()
}
function openCoverDialog(toCategoryId?: string) {
  coverDialogError.value = ''
  const firstId = categories.value[0]?.id ?? ''
  const secondId = categories.value[1]?.id ?? firstId
  const toId = toCategoryId ?? secondId
  Object.assign(coverForm, { toCategoryId: toId, fromCategoryId: firstId === toId ? secondId : firstId, amountCents: 0, amountInput: '0,00' })
  dialogs.value?.openCover()
}
function openQuickTxDialog(categoryId = '') {
  quickTxDialogError.value = ''
  const now = todayIso()
  const alt = accounts.value.find((a) => String(a.id) !== String(quickTxForm.accountId))
  Object.assign(quickTxForm, {
    categoryId: categoryId || categories.value[0]?.id || '',
    date: now,
    effectiveDate: now,
    payee: '',
    direction: 'outflow',
    amountCents: 0,
    amountInput: '0,00',
    status: 'uncleared',
    createTransfer: false,
    transferAccountId: alt ? String(alt.id) : '',
  })
  dialogs.value?.openQuickTx()
}

// Submits
async function handleSaveGroup() {
  groupDialogError.value = ''
  if (!canSubmitGroup.value) return
  try {
    const ok = groupForm.mode === 'create' ? await createGroup(groupForm.name) : await updateGroup(groupForm.id, groupForm.name)
    if (ok) dialogs.value?.closeGroup()
  } catch (err: any) { groupDialogError.value = err?.message ?? 'Erro ao salvar grupo.' }
}
async function handleDeleteGroup() {
  deleteGroupDialogError.value = ''
  try {
    if (await deleteGroup(deleteGroupState.id)) dialogs.value?.closeDeleteGroup()
  } catch (err: any) { deleteGroupDialogError.value = err?.message ?? 'Erro ao excluir grupo.' }
}
async function handleSaveAllocation() {
  allocationDialogError.value = ''
  if (!allocationForm.categoryId) return
  try {
    await saveAllocationWithMode({ categoryId: allocationForm.categoryId, amountCents: allocationForm.amountCents, mode: allocationForm.propagationMode, monthsCount: allocationForm.futureMonthsCount })
    dialogs.value?.closeAllocation()
  } catch (err: any) { allocationDialogError.value = err?.message ?? 'Erro ao salvar valor alocado.' }
}
async function handleSaveCategoryAndMeta() {
  categoryMetaDialogError.value = ''
  if (!canSubmitCategoryMeta.value) return
  const normalizedIcon = categoryMetaForm.icon.trim() || null

  try {
    let targetCategoryId = categoryMetaForm.id
    if (categoryMetaForm.mode === 'create') {
      const ok = await (createCategory as any)(
        categoryMetaForm.groupId,
        categoryMetaForm.name,
        categoryMetaForm.rolloverAvailable,
        categoryMetaForm.kind,
        normalizedIcon,
      )
      if (!ok) return
      const createdCat = [...categories.value]
        .reverse()
        .find(
          (c) =>
            c.group_id === categoryMetaForm.groupId &&
            c.name.trim().toLowerCase() === categoryMetaForm.name.trim().toLowerCase(),
        )
      if (!createdCat) {
        await loadMonthAndStructure()
        dialogs.value?.closeCategoryMeta()
        return
      }
      targetCategoryId = createdCat.id
    } else {
      await (updateCategory as any)(
        categoryMetaForm.id,
        categoryMetaForm.groupId,
        categoryMetaForm.name,
        categoryMetaForm.rolloverAvailable,
        categoryMetaForm.kind,
        normalizedIcon,
      )
    }

    if (categoryMetaForm.strategyMode === 'allocation') {
      if (categoryMetaForm.mode === 'edit' || categoryMetaForm.allocationCents !== 0) {
        await saveAllocationWithMode({
          categoryId: targetCategoryId,
          amountCents: categoryMetaForm.allocationCents,
          mode: categoryMetaForm.propagationMode,
          monthsCount: categoryMetaForm.futureMonthsCount,
        })
      }
    } else {
      await createGoalPlan({
        categoryId: targetCategoryId,
        targetAmountCents: categoryMetaForm.goalTargetCents,
        months: effectiveGoalMonths.value,
      })
    }

    await loadMonthAndStructure()
    dialogs.value?.closeCategoryMeta()
  } catch (err: any) {
    categoryMetaDialogError.value = err?.message ?? 'Erro ao salvar categoria/meta.'
  }
}
async function handleDeleteCategory() {
  deleteCategoryDialogError.value = ''
  try {
    if (await deleteCategory(deleteCategoryState.id)) dialogs.value?.closeDeleteCategory()
  } catch (err: any) { deleteCategoryDialogError.value = err?.message ?? 'Erro ao excluir categoria.' }
}
async function handleRebalance() {
  rebalanceDialogError.value = ''
  if (!canSubmitRebalance.value) return
  try {
    if (await rebalanceGoal({ goalId: rebalanceForm.goalId, shortfallCents: rebalanceForm.shortfallCents, strategy: rebalanceForm.strategy })) dialogs.value?.closeRebalance()
  } catch (err: any) { rebalanceDialogError.value = err?.message ?? 'Erro ao rebalancear meta.' }
}
async function handleCover() {
  coverDialogError.value = ''
  if (!canSubmitCover.value) return
  try {
    if (await submitCoverSameMonth({ fromCategoryId: coverForm.fromCategoryId, toCategoryId: coverForm.toCategoryId, amountCents: coverForm.amountCents })) dialogs.value?.closeCover()
  } catch (err: any) { coverDialogError.value = err?.message ?? 'Erro ao cobrir déficit.' }
}
async function handleQuickTx() {
  quickTxDialogError.value = ''
  if (!canSubmitQuickTx.value) return
  const signedCents = quickTxForm.direction === 'outflow' ? -Math.abs(quickTxForm.amountCents) : Math.abs(quickTxForm.amountCents)
  try {
    const createdId = await createQuickTransaction({
      accountId: quickTxForm.accountId,
      categoryId: quickTxForm.categoryId,
      date: quickTxForm.date,
      effectiveDate: quickTxForm.effectiveDate,
      payee: quickTxForm.payee,
      amountCents: signedCents,
      status: quickTxForm.status,
    })
    if (!createdId) return

    const createdIds = [createdId]

    if (
      selectedQuickTxCategory.value?.kind === 'goal' &&
      quickTxForm.createTransfer &&
      quickTxForm.transferAccountId &&
      quickTxForm.transferAccountId !== quickTxForm.accountId
    ) {
      const cleanBudgetId = getValidBudgetId()
      const absCents = Math.abs(quickTxForm.amountCents)
      const destAccName = accounts.value.find((a) => String(a.id) === String(quickTxForm.transferAccountId))?.name ?? 'Poupança'
      const origAccName = accounts.value.find((a) => String(a.id) === String(quickTxForm.accountId))?.name ?? 'Conta'
      if (cleanBudgetId) {
        const { data: transferRows, error: transferErr } = await (supabase as any)
          .from('transactions')
          .insert([
            { budget_id: cleanBudgetId, account_id: quickTxForm.accountId, category_id: null, date: quickTxForm.date, payee: `Transferência para ${destAccName}`, amount: -absCents, status: quickTxForm.status },
            { budget_id: cleanBudgetId, account_id: quickTxForm.transferAccountId, category_id: null, date: quickTxForm.date, payee: `Transferência de ${origAccName}`, amount: absCents, status: quickTxForm.status },
          ])
          .select('id')
        if (transferErr) throw transferErr
        for (const r of transferRows ?? []) {
          if (r?.id) createdIds.push(String(r.id))
        }
      }
    }

    dialogs.value?.closeQuickTx()

    const snackbarApi = snackbar as Record<string, any>
    if (typeof snackbarApi.notifyUndoable === 'function') {
      snackbarApi.notifyUndoable('Movimento lançado.', {
        label: 'Desfazer',
        run: async () => {
          await deleteTransactions(createdIds)
          await loadMonthAndStructure()
        },
      })
    }
  } catch (err: any) {
    quickTxDialogError.value = err?.message ?? 'Erro ao lançar movimento.'
  }
}

onMounted(async () => {
  syncMobileMedia()
  window.addEventListener('resize', syncMobileMedia)
  window.addEventListener('pointerdown', handleOutsideClick)
  window.addEventListener('keydown', handleEscape)

  loadSettings()
  const active = getCurrentCycleKey()
  selectedYear.value = active.year
  selectedMonth.value = active.month
  await initBudgetContext()
  loadCollapsedGroups()
  await loadCycle()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncMobileMedia)
  window.removeEventListener('pointerdown', handleOutsideClick)
  window.removeEventListener('keydown', handleEscape)
})
</script>

<template>
  <main class="budget-page">
    <div class="budget-sticky-head">
      <section class="cycle-toolbar" aria-labelledby="contexto-mes">
        <div class="cycle-picker">
          <button
            type="button"
            class="icon-btn"
            :disabled="loading || persistingOrder"
            title="Mês anterior"
            aria-label="Mês anterior"
            @click="shiftSelectedCycle(-1)"
          >
            <span class="material-symbols-outlined">chevron_left</span>
          </button>

          <button
            ref="cycleTriggerRef"
            type="button"
            class="cycle-trigger tabular-nums"
            :disabled="loading || persistingOrder"
            :aria-expanded="pickerOpen"
            aria-haspopup="dialog"
            @click="toggleCyclePicker"
          >
            <span class="material-symbols-outlined is-sm" aria-hidden="true">calendar_month</span>
            <span>{{ formattedCycleTrigger }}</span>
          </button>

          <button
            type="button"
            class="icon-btn"
            :disabled="loading || persistingOrder"
            title="Próximo mês"
            aria-label="Próximo mês"
            @click="shiftSelectedCycle(1)"
          >
            <span class="material-symbols-outlined">chevron_right</span>
          </button>
        </div>

        <div class="ready-to-assign" :class="`rta-${readyToAssignState}`">
          <span class="rta-label">A alocar</span>
          <strong class="rta-value tabular-nums">{{ formatCentsToBrl(readyToAssign) }}</strong>
        </div>
      </section>

      <aside
        v-if="!isCurrentCycle"
        class="other-month-banner"
        role="status"
        aria-live="polite"
      >
        <div class="other-month-banner__copy">
          <span class="material-symbols-outlined is-sm" aria-hidden="true">info</span>
          <span>
            Você está vendo orçamentos de outro mês
            <strong class="tabular-nums">({{ selectedCycleLabel }})</strong>.
            <template v-if="isFutureSelectedCycle">
              Projeções futuras consideradas neste ciclo.
            </template>
          </span>
        </div>
        <button type="button" :disabled="loading || persistingOrder" @click="goToCurrentCycle">
          Voltar para o mês atual
        </button>
      </aside>

      <section class="budget-actions" aria-labelledby="acoes-orcamento">
        <h2 id="acoes-orcamento" class="sr-only">Ações</h2>

        <button type="button" class="desktop-action" @click="openCreateGroupDialog">
          Novo grupo
        </button>
        <button
          type="button"
          class="desktop-action"
          :disabled="categories.length < 2"
          @click="openCoverDialog()"
        >
          Cobrir déficit
        </button>

        <button type="button" class="btn-primary" id="movement" @click="openQuickTxDialog()">
          Lançar movimento
        </button>

        <button
          ref="moreActionsTriggerRef"
          type="button"
          class="mobile-more-trigger"
          aria-label="Mais ações"
          aria-haspopup="menu"
          :aria-expanded="moreActionsOpen"
          @click="toggleMoreActions"
        >
          <span class="material-symbols-outlined" aria-hidden="true">more_vert</span>
        </button>

        <div
          v-if="moreActionsOpen"
          ref="moreActionsPopoverRef"
          class="more-actions-popover"
          role="menu"
          aria-label="Mais ações do orçamento"
        >
          <button
            type="button"
            role="menuitem"
            @click="triggerMoreAction(openCreateGroupDialog)"
          >
            <span class="material-symbols-outlined menu-icon" aria-hidden="true">create_new_folder</span>
            <span>Novo grupo</span>
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="categories.length < 2"
            @click="triggerMoreAction(() => openCoverDialog())"
          >
            <span class="material-symbols-outlined menu-icon" aria-hidden="true">healing</span>
            <span>Cobrir déficit</span>
          </button>
        </div>
      </section>

      <div class="budget-columns-bar" aria-hidden="true">
        <span class="budget-col-label">Categoria</span>
        <span class="budget-col-label is-num">Alocado</span>
        <span class="budget-col-label is-num">Atividade</span>
        <span class="budget-col-label is-num">Disponível</span>
        <span class="budget-col-spacer" />
      </div>
    </div>

    <!-- Popover ancorado (desktop) -->
    <div
      v-if="pickerOpen && !isMobilePicker"
      ref="cyclePopoverRef"
      class="cycle-popover"
      role="dialog"
      aria-label="Selecionar mês e ano"
    >
      <div class="cycle-year-row">
        <button type="button" class="icon-btn" aria-label="Ano anterior" @click="draftYear -= 1">
          <span class="material-symbols-outlined">chevron_left</span>
        </button>
        <input
          v-model.number="draftYear"
          type="number"
          min="2000"
          max="2100"
          step="1"
          aria-label="Ano"
          class="year-input tabular-nums"
        >
        <button type="button" class="icon-btn" aria-label="Próximo ano" @click="draftYear += 1">
          <span class="material-symbols-outlined">chevron_right</span>
        </button>
      </div>

      <div class="cycle-months-grid">
        <button
          v-for="(label, idx) in MONTH_SHORT_NAMES"
          :key="label"
          type="button"
          :class="{ 'is-selected': draftMonth === idx + 1 }"
          @click="draftMonth = idx + 1"
        >
          {{ label }}
        </button>
      </div>

      <div class="cycle-picker-footer">
        <button type="button" @click="pickCurrentCycleFromModal">Mês atual</button>
        <button type="button" class="btn-primary" @click="applyCyclePicker">Aplicar</button>
      </div>
    </div>

    <!-- Dialog bottom sheet (mobile) -->
    <dialog
      ref="cycleDialogRef"
      class="cycle-dialog"
      aria-label="Selecionar mês e ano"
      @click="onCycleDialogBackdropClick"
      @close="pickerOpen = false"
    >
      <div class="cycle-dialog__header">
        <strong>Selecionar ciclo</strong>
        <button type="button" class="icon-btn" aria-label="Fechar" @click="closeCyclePicker">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>

      <div class="cycle-year-row">
        <button type="button" class="icon-btn" aria-label="Ano anterior" @click="draftYear -= 1">
          <span class="material-symbols-outlined">chevron_left</span>
        </button>
        <input
          v-model.number="draftYear"
          type="number"
          min="2000"
          max="2100"
          step="1"
          aria-label="Ano"
          class="year-input tabular-nums"
        >
        <button type="button" class="icon-btn" aria-label="Próximo ano" @click="draftYear += 1">
          <span class="material-symbols-outlined">chevron_right</span>
        </button>
      </div>

      <div class="cycle-months-grid">
        <button
          v-for="(label, idx) in MONTH_SHORT_NAMES"
          :key="label"
          type="button"
          :class="{ 'is-selected': draftMonth === idx + 1 }"
          @click="draftMonth = idx + 1"
        >
          {{ label }}
        </button>
      </div>

      <div class="cycle-picker-footer">
        <button type="button" @click="pickCurrentCycleFromModal">Mês atual</button>
        <button type="button" class="btn-primary" @click="applyCyclePicker">Aplicar</button>
      </div>
    </dialog>

    <section class="budget-groups" aria-labelledby="envelopes-mes">
      <h2 id="envelopes-mes" class="sr-only">Grupos e categorias do ciclo</h2>

      <OrcBudgetGroupCard
        v-for="group in groups"
        :key="group.id"
        :group="group"
        :collapsed="collapsedGroupIds.includes(String(group.id))"
        :categories="categoriesByGroup.get(group.id) ?? []"
        :month-row-by-category-id="monthRowByCategoryId"
        :get-progress="getCategoryProgress"
        @toggle-collapse="toggleGroupCollapsed"
        @group-drag-start="onGroupDragStart"
        @group-drop="onGroupDrop"
        @category-drag-start="onCategoryDragStart"
        @category-drop="onCategoryDrop"
        @create-category="openCreateCategoryDialog"
        @adjust-group="adjustGroupGoalsToActivity"
        @edit-group="openEditGroupDialog"
        @delete-group="openDeleteGroupDialog"
        @quick-tx="openQuickTxDialog"
        @edit-allocation="openAllocationDialog"
        @edit-category-meta="openEditCategoryAndMetaDialog"
        @adjust-category="adjustCategoryGoalToActivity"
        @cover-category="openCoverDialog"
        @rebalance-category="openRebalanceDialog"
        @delete-category="openDeleteCategoryDialog"
      />
    </section>

    <OrcBudgetDialogs
      ref="dialogs"
      :groups="groups"
      :categories="categories"
      :accounts="accounts"
      :effective-goal-months="effectiveGoalMonths"
      :selected-quick-tx-category="selectedQuickTxCategory"
      :transfer-destination-accounts="transferDestinationAccounts"
      :can-submit-group="canSubmitGroup"
      :can-submit-category-meta="canSubmitCategoryMeta"
      :can-submit-rebalance="canSubmitRebalance"
      :can-submit-cover="canSubmitCover"
      :can-submit-quick-tx="canSubmitQuickTx"
      :group-dialog-error="groupDialogError"
      :delete-group-dialog-error="deleteGroupDialogError"
      :category-meta-dialog-error="categoryMetaDialogError"
      :allocation-dialog-error="allocationDialogError"
      :delete-category-dialog-error="deleteCategoryDialogError"
      :rebalance-dialog-error="rebalanceDialogError"
      :cover-dialog-error="coverDialogError"
      :quick-tx-dialog-error="quickTxDialogError"
      :group-form="groupForm"
      :delete-group-state="deleteGroupState"
      :category-meta-form="categoryMetaForm"
      :allocation-form="allocationForm"
      :delete-category-state="deleteCategoryState"
      :rebalance-form="rebalanceForm"
      :cover-form="coverForm"
      :quick-tx-form="quickTxForm"
      @save-allocation="handleSaveAllocation"
      @save-group="handleSaveGroup"
      @delete-group="handleDeleteGroup"
      @save-category-meta="handleSaveCategoryAndMeta"
      @delete-category="handleDeleteCategory"
      @rebalance="handleRebalance"
      @cover="handleCover"
      @quick-tx="handleQuickTx"
      @apply-assigned-quick-tx="applyAssignedToQuickTx"
    />

    <OrcSnackbar
      :message="snackbarMessage"
      :kind="snackbarKind"
      :undo-label="snackbarUndoLabel"
      :undo-disabled="snackbarUndoDisabled"
      @undo="triggerSnackbarUndo"
      @dismiss="clearSnackbar"
    />
  </main>
</template>

<style scoped>
.budget-page {
  --num-col-w: 8rem;
  --actions-col-w: 2rem;
  --cell-pad-x: 0.5rem;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  max-width: 100%;
  overflow: hidden;
  align-self: stretch;
  justify-self: stretch;
}

.budget-sticky-head {
  display: grid;
  min-width: 0;
  max-width: 100%;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.cycle-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem;
  background-color: var(--color-surface);
}

.cycle-picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.cycle-trigger {
  anchor-name: --cycle-trigger;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.65rem;
  border-radius: 0;
  border: none;
  border-inline: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
  font-weight: 500;
  cursor: pointer;
}

.icon-btn {
  height: 100%;
  border: none;
  border-radius: 0;
}

.cycle-trigger:hover:not(:disabled) {
  background: var(--color-surface-hover);
}

.year-input {
  width: 100%;
  text-align: center;
}

.cycle-popover {
  position: fixed;
  position-anchor: --cycle-trigger;
  top: calc(anchor(bottom) + 6px);
  left: anchor(left);
  z-index: 900;
  width: min(19rem, calc(100vw - 1rem));
  padding: 0.75rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: 0 12px 28px color-mix(in oklch, var(--color-text) 16%, transparent);
}

.cycle-dialog {
  width: 100%;
  max-width: none;
  margin: auto 0 0;
  padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom));
  border: 0;
  border-top: 1px solid var(--color-border);
  border-radius: var(--radius-lg, 1rem) var(--radius-lg, 1rem) 0 0;
  background: var(--color-surface);
  color: var(--color-text);
}

.cycle-dialog::backdrop {
  background: color-mix(in oklch, var(--color-text) 38%, transparent);
}

.cycle-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.cycle-year-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.cycle-months-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.35rem;
  margin-top: 0.75rem;
}

.cycle-months-grid button.is-selected {
  border-color: var(--color-text);
  font-weight: 600;
  background: var(--color-surface-hover);
}

.cycle-picker-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.85rem;
}

.other-month-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid color-mix(in oklch, var(--status-yellow-text, oklch(0.65 0.15 80)) 45%, var(--color-border));
  border-radius: var(--radius-md);
  background-color: color-mix(in oklch, var(--status-yellow-text, oklch(0.65 0.15 80)) 12%, var(--color-surface));
  font-size: 0.88rem;
}

.other-month-banner__copy {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

#movement {
  margin-left: auto;
}

.ready-to-assign {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin-left: auto;
  text-align: right;
}

.rta-label {
  font-size: 0.85rem;
  font-weight: 400;
  color: var(--color-text-muted);
}

.rta-value {
  font-size: 2rem;
  line-height: 1.1;
  font-weight: 400;
  letter-spacing: -0.02em;
}

.rta-pending .rta-value {
  color: var(--status-green-text);
}

.rta-balanced .rta-value {
  color: var(--color-text-muted);
}

.rta-negative .rta-value {
  color: var(--status-red-text);
}

.budget-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.5rem;
  background-color: var(--color-surface);
}

.mobile-more-trigger,
.more-actions-popover {
  display: none;
}

.budget-columns-bar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(3, var(--num-col-w)) var(--actions-col-w);
  align-items: center;
  gap: 0;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
}

.budget-columns-bar > .budget-col-label {
  padding: 0.5rem var(--cell-pad-x);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.budget-columns-bar > .budget-col-label:first-child {
  padding-left: 3.75rem;
}

.budget-col-label.is-num {
  text-align: right;
}

.budget-col-spacer {
  width: var(--actions-col-w);
}

.budget-groups {
  display: grid;
  align-content: start;
  gap: 0;
  width: 100%;
  min-width: 0;
  min-height: 0;
  max-width: 100%;
  overflow-y: auto;
  overflow-x: clip;
  overscroll-behavior: contain;
}

@media (max-width: 720px) {
  .budget-page {
    --num-col-w: 4.85rem;
    --actions-col-w: 1.75rem;
    --cell-pad-x: 0.2rem;
    height: calc(100dvh - var(--app-header-height, 0px));
    min-height: 0;
  }

  .budget-groups {
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }

  .budget-columns-bar {
    padding-inline: 0;
  }

  .budget-columns-bar > .budget-col-label {
    padding-inline: var(--cell-pad-x);
    font-size: 0.65rem;
    letter-spacing: 0.02em;
  }

  .budget-columns-bar > .budget-col-label:first-child {
    padding-left: 1.35rem;
  }

  .cycle-toolbar {
    gap: 1rem;
  }

  .cycle-picker {
    width: 100%;
    justify-content: space-between;
  }

  .cycle-trigger {
    flex: 1 1 auto;
    justify-content: center;
  }

  .ready-to-assign {
    width: 100%;
    margin-left: 0;
    align-items: center;
    gap: 0;
    flex-direction: column-reverse;
  }

  .rta-value {
    font-size: 2.5rem;
    font-weight: 400;
  }

  .budget-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.4rem;
  }

  .desktop-action {
    display: none;
  }

  #movement {
    width: 100%;
    margin-left: 0;
  }

  .mobile-more-trigger {
    anchor-name: --more-actions-trigger;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 100%;
    min-height: 2.35rem;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
  }

  .mobile-more-trigger:hover {
    background: var(--color-surface-hover);
  }

  .more-actions-popover {
    position: fixed;
    position-anchor: --more-actions-trigger;
    top: calc(anchor(bottom) + 6px);
    right: anchor(right);
    z-index: 950;
    min-width: 12.5rem;
    display: grid;
    gap: 0.1rem;
    padding: 0.35rem;
    border: 1px solid var(--color-border-strong, var(--color-border));
    border-radius: var(--radius-md);
    background: var(--color-surface);
    box-shadow: 0 12px 28px color-mix(in oklch, var(--color-text) 16%, transparent);
  }

  .more-actions-popover button {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 0.5rem;
    width: 100%;
    padding: 0.55rem 0.65rem;
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text);
    font-size: 0.88rem;
    text-align: left;
    cursor: pointer;
  }

  .more-actions-popover button:hover:not(:disabled) {
    background: color-mix(in oklch, var(--color-surface) 84%, var(--color-text) 16%);
  }

  .more-actions-popover button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .more-actions-popover .menu-icon {
    font-size: 1.05rem;
    opacity: 0.8;
    flex-shrink: 0;
  }
}
</style>