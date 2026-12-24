<script setup lang="ts">
useSeoMeta({
  title: 'Movimentações',
})

import { digitsToSignedCents, formatCentsInput, formatCentsToBrl } from '~/utils/currency'
import type { TxStatus } from '~/composables/useOrcAccountsLedger'

type TxKind = 'expense' | 'income' | 'transfer'

const route = useRoute()
const supabase = useSupabaseClient()

const {
  rows,
  loading,
  errorMessage,
  filters,
  fetchAuditTransactions,
  resetFilters,
} = useOrcTransactionsQuery()

const {
  accounts,
  loadAccounts,
  refreshLedger,
  createTransaction,
  updateTransaction,
  createTransfer,
  deleteTransactions,
  getValidBudgetId,
} = useOrcAccountsLedger()

const {
  message: snackbarMessage,
  kind: snackbarKind,
  actionKey: snackbarActionKey,
  clear: clearSnackbar,
} = useOrcSnackbar()

function showSnackbar(text: string, nextKind: 'status' | 'alert' = 'status') {
  snackbarMessage.value = text
  snackbarKind.value = nextKind
  snackbarActionKey.value += 1
}

const categories = ref<Array<{ id: string; name: string; group_name?: string }>>([])
const updatingIds = reactive<Record<string, boolean>>({})
const selectedIds = ref<string[]>([])
const deletingBatch = ref(false)
const deleteError = ref('')
const filtersOpen = ref(false)

const deleteDialog = ref<HTMLDialogElement | null>(null)
const pendingDeleteTargets = ref<Array<Record<string, any>>>([])

const createDialog = ref<HTMLDialogElement | null>(null)
const creatingTx = ref(false)
const createError = ref('')
const createEffectiveDateManuallyEdited = ref(false)

const editDialog = ref<HTMLDialogElement | null>(null)
const editingTx = ref(false)
const editError = ref('')
const editingTarget = ref<Record<string, any> | null>(null)
const editEffectiveDateManuallyEdited = ref(false)

const todayIso = () => new Date().toISOString().slice(0, 10)

const txForm = reactive({
  kind: 'expense' as TxKind,
  accountId: '',
  toAccountId: '',
  categoryId: '' as string,
  date: todayIso(),
  effectiveDate: todayIso(),
  payee: '',
  memo: '',
  amountCents: 0,
  amountInput: '0,00',
  status: 'cleared' as TxStatus,
})

const editForm = reactive({
  id: '',
  isTransfer: false,
  isIncome: false,
  accountId: '',
  categoryId: '' as string,
  date: todayIso(),
  effectiveDate: todayIso(),
  payee: '',
  memo: '',
  amountCents: 0,
  amountInput: '0,00',
  status: 'cleared' as TxStatus,
})

// Automação de Data efetiva (Nova movimentação)
const createEffectiveDateModel = computed({
  get: () => txForm.effectiveDate || txForm.date,
  set: (val: string) => {
    createEffectiveDateManuallyEdited.value = true
    txForm.effectiveDate = val
  },
})

watch(
  () => txForm.date,
  (nextDate) => {
    if (!createEffectiveDateManuallyEdited.value) {
      txForm.effectiveDate = nextDate
    }
  },
)

// Automação de Data efetiva (Editar movimentação)
const editEffectiveDateModel = computed({
  get: () => editForm.effectiveDate || editForm.date,
  set: (val: string) => {
    editEffectiveDateManuallyEdited.value = true
    editForm.effectiveDate = val
  },
})

watch(
  () => editForm.date,
  (nextDate) => {
    if (!editEffectiveDateManuallyEdited.value) {
      editForm.effectiveDate = nextDate
    }
  },
)

const activeFiltersCount = computed(() => {
  let count = 0
  if (filters.value.accountId) count += 1
  if (filters.value.status) count += 1
  if (filters.value.dateFrom) count += 1
  if (filters.value.dateTo) count += 1
  if (filters.value.search?.trim()) count += 1
  return count
})

const accountNameById = computed(() => {
  const map = new Map<string, string>()
  for (const acc of accounts.value) {
    map.set(String(acc.id), String(acc.name ?? ''))
  }
  return map
})

function resolveTxId(tx: Record<string, any>): string {
  return String(tx.id ?? tx.transaction_id ?? '')
}

function isTxTransfer(tx: Record<string, any>): boolean {
  if (Boolean(tx.is_transfer || tx.transfer_group_id || tx.paired_transaction_id)) {
    return true
  }
  const payee = String(tx.payee ?? '').trim().toLowerCase()
  return tx.category_id == null && (payee.startsWith('transferência') || payee.startsWith('transfer '))
}

function resolveTxAmountCents(tx: Record<string, any>): number {
  if (tx.amount !== undefined && tx.amount !== null) {
    const val = Number(tx.amount)
    return Number.isFinite(val) ? val : 0
  }
  const dec = Number(tx.amount_decimal ?? 0)
  return Number.isFinite(dec) ? Math.round(dec * 100) : 0
}

const visibleTxIds = computed(() => rows.value.map(resolveTxId).filter(Boolean))

const allVisibleSelected = computed(
  () => visibleTxIds.value.length > 0 && visibleTxIds.value.every((id) => selectedIds.value.includes(id)),
)

const summary = computed(() => {
  let inflow = 0
  let outflow = 0

  for (const tx of rows.value) {
    const cents = resolveTxAmountCents(tx)
    if (cents >= 0) inflow += cents
    else outflow += cents
  }

  return {
    count: rows.value.length,
    inflow,
    outflow,
    net: inflow + outflow,
  }
})

async function loadCategories() {
  const budgetId = getValidBudgetId()
  let query = supabase
    .from('categories')
    .select('id, name, is_hidden')
    .eq('is_hidden', false)
    .order('sort_order', { ascending: true })

  if (budgetId) {
    query = query.eq('budget_id', budgetId)
  }

  const { data, error } = await query
  if (!error) {
    categories.value = (data ?? []) as Array<{ id: string; name: string }>
  }
}

function setTxAmountInput(raw: string) {
  const absCents = Math.abs(digitsToSignedCents(raw, false))
  txForm.amountCents = absCents
  txForm.amountInput = formatCentsInput(absCents, false)
}

function setEditAmountInput(raw: string) {
  const absCents = Math.abs(digitsToSignedCents(raw, false))
  editForm.amountCents = absCents
  editForm.amountInput = formatCentsInput(absCents, false)
}

function openCreateDialog(defaultKind: TxKind = 'expense') {
  createError.value = ''
  const now = todayIso()
  createEffectiveDateManuallyEdited.value = false
  txForm.kind = defaultKind
  txForm.accountId = filters.value.accountId || String(accounts.value[0]?.id ?? '')
  const secondAcc = accounts.value.find((a) => String(a.id) !== txForm.accountId)
  txForm.toAccountId = String(secondAcc?.id ?? '')
  txForm.categoryId = defaultKind === 'expense' ? String(categories.value[0]?.id ?? '') : ''
  txForm.date = now
  txForm.effectiveDate = now
  txForm.payee = ''
  txForm.memo = ''
  txForm.amountCents = 0
  txForm.amountInput = '0,00'
  txForm.status = 'cleared'
  createDialog.value?.showModal()
}

function closeCreateDialog() {
  if (creatingTx.value) return
  createError.value = ''
  createDialog.value?.close()
}

async function handleCreateTransaction() {
  createError.value = ''
  if (!txForm.accountId) {
    createError.value = 'Selecione a conta de origem.'
    return
  }
  if (txForm.amountCents <= 0) {
    createError.value = 'Informe um valor maior que zero.'
    return
  }

  creatingTx.value = true
  try {
    const budgetId = getValidBudgetId() ?? undefined

    if (txForm.kind === 'transfer') {
      if (!txForm.toAccountId || txForm.toAccountId === txForm.accountId) {
        createError.value = 'Selecione uma conta de destino diferente da origem.'
        return
      }
      await createTransfer({
        budgetId,
        fromAccountId: txForm.accountId,
        toAccountId: txForm.toAccountId,
        amountCents: txForm.amountCents,
        date: txForm.date,
        memo: txForm.memo.trim() || null,
      })
      showSnackbar('Transferência registrada.', 'status')
    } else {
      const signedAmount = txForm.kind === 'expense' ? -Math.abs(txForm.amountCents) : Math.abs(txForm.amountCents)
      await createTransaction({
        budget_id: budgetId ?? '',
        account_id: txForm.accountId,
        category_id: txForm.kind === 'expense' ? txForm.categoryId || null : null,
        date: txForm.date,
        effective_date: txForm.effectiveDate || null,
        payee: txForm.payee.trim() || (txForm.kind === 'income' ? 'Entrada' : 'Saída'),
        memo: txForm.memo.trim() || null,
        amount: signedAmount,
        status: txForm.status,
      })
      showSnackbar(txForm.kind === 'income' ? 'Entrada registrada.' : 'Saída registrada.', 'status')
    }

    await Promise.all([fetchAuditTransactions(), refreshLedger()])
    createDialog.value?.close()
  } catch (err: any) {
    createError.value = err?.message ?? 'Erro ao salvar movimentação.'
  } finally {
    creatingTx.value = false
  }
}

function openEditDialog(tx: Record<string, any>) {
  editError.value = ''
  editingTarget.value = tx
  const id = resolveTxId(tx)
  const amountCents = resolveTxAmountCents(tx)
  const isTransfer = isTxTransfer(tx)
  const baseDate = String(tx.date ?? todayIso()).slice(0, 10)
  const effDate = tx.effective_date ? String(tx.effective_date).slice(0, 10) : baseDate

  editEffectiveDateManuallyEdited.value = effDate !== baseDate
  editForm.id = id
  editForm.isTransfer = isTransfer
  editForm.isIncome = amountCents >= 0
  editForm.accountId = String(tx.account_id ?? accounts.value[0]?.id ?? '')
  editForm.categoryId = tx.category_id ? String(tx.category_id) : ''
  editForm.date = baseDate
  editForm.effectiveDate = effDate
  editForm.payee = String(tx.payee ?? '')
  editForm.memo = String(tx.memo ?? '')
  editForm.amountCents = Math.abs(amountCents)
  editForm.amountInput = formatCentsInput(Math.abs(amountCents), false)
  editForm.status = (tx.status as TxStatus) || 'uncleared'

  editDialog.value?.showModal()
}

function closeEditDialog() {
  if (editingTx.value) return
  editError.value = ''
  editingTarget.value = null
  editDialog.value?.close()
}

async function handleUpdateTransaction() {
  if (!editForm.id) return
  editError.value = ''

  if (!editForm.isTransfer) {
    if (!editForm.accountId) {
      editError.value = 'Selecione a conta.'
      return
    }
    if (editForm.amountCents <= 0) {
      editError.value = 'Informe um valor maior que zero.'
      return
    }
  }

  editingTx.value = true
  updatingIds[editForm.id] = true

  try {
    const patch = editForm.isTransfer
      ? {
          date: editForm.date,
          effective_date: editForm.effectiveDate || null,
          memo: editForm.memo.trim() || null,
          status: editForm.status,
        }
      : {
          account_id: editForm.accountId,
          category_id: editForm.isIncome ? null : editForm.categoryId || null,
          date: editForm.date,
          effective_date: editForm.effectiveDate || null,
          payee: editForm.payee.trim() || (editForm.isIncome ? 'Entrada' : 'Saída'),
          memo: editForm.memo.trim() || null,
          amount: editForm.isIncome ? Math.abs(editForm.amountCents) : -Math.abs(editForm.amountCents),
          status: editForm.status,
        }

    await updateTransaction(editForm.id, patch)
    await Promise.all([fetchAuditTransactions(), refreshLedger()])
    showSnackbar('Movimentação atualizada.', 'status')
    editingTarget.value = null
    editDialog.value?.close()
  } catch (err: any) {
    editError.value = err?.message ?? 'Erro ao atualizar movimentação.'
  } finally {
    updatingIds[editForm.id] = false
    editingTx.value = false
  }
}

function toggleSelectAll(checked: boolean) {
  selectedIds.value = checked ? [...visibleTxIds.value] : []
}

function toggleSelectTx(id: string, checked: boolean) {
  if (!id) return
  if (checked) {
    if (!selectedIds.value.includes(id)) selectedIds.value = [...selectedIds.value, id]
  } else {
    selectedIds.value = selectedIds.value.filter((item) => item !== id)
  }
}

function openDeleteSingle(tx: Record<string, any>) {
  deleteError.value = ''
  pendingDeleteTargets.value = [tx]
  deleteDialog.value?.showModal()
}

function openDeleteSelected() {
  if (selectedIds.value.length === 0) return
  deleteError.value = ''
  const selectedSet = new Set(selectedIds.value)
  pendingDeleteTargets.value = rows.value.filter((tx) => selectedSet.has(resolveTxId(tx)))
  deleteDialog.value?.showModal()
}

function closeDeleteDialog() {
  if (deletingBatch.value) return
  deleteError.value = ''
  pendingDeleteTargets.value = []
  deleteDialog.value?.close()
}

async function collectIdsWithTransferPairs(targets: Array<Record<string, any>>): Promise<string[]> {
  const ids = new Set<string>()
  const transferGroupIds = new Set<string>()

  for (const tx of targets) {
    const id = resolveTxId(tx)
    if (id) ids.add(id)
    if (tx.paired_transaction_id) ids.add(String(tx.paired_transaction_id))
    if (tx.transfer_group_id) transferGroupIds.add(String(tx.transfer_group_id))
  }

  if (transferGroupIds.size > 0) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id')
      .in('transfer_group_id', Array.from(transferGroupIds))

    if (error) throw error
    for (const row of data ?? []) {
      const pairId = String((row as { id?: string }).id ?? '')
      if (pairId) ids.add(pairId)
    }
  }

  return Array.from(ids)
}

async function confirmDeleteTransactions() {
  if (pendingDeleteTargets.value.length === 0) return

  deletingBatch.value = true
  deleteError.value = ''

  const targetIds = pendingDeleteTargets.value.map(resolveTxId).filter(Boolean)
  for (const id of targetIds) updatingIds[id] = true

  try {
    const idsToDelete = await collectIdsWithTransferPairs(pendingDeleteTargets.value)
    await deleteTransactions(idsToDelete)

    const deletedSet = new Set(idsToDelete)
    selectedIds.value = selectedIds.value.filter((id) => !deletedSet.has(id))

    await Promise.all([fetchAuditTransactions(), refreshLedger()])
    showSnackbar(
      idsToDelete.length === 1
        ? 'Movimentação excluída.'
        : `${idsToDelete.length} movimentações excluídas.`,
      'status',
    )
    pendingDeleteTargets.value = []
    deleteDialog.value?.close()
  } catch (err: any) {
    deleteError.value = err?.message ?? 'Erro ao excluir movimentação.'
  } finally {
    for (const id of targetIds) updatingIds[id] = false
    deletingBatch.value = false
  }
}

async function handleStatusChange(tx: Record<string, any>, nextStatus: TxStatus) {
  const id = resolveTxId(tx)
  if (!id) return

  const prevStatus = (tx.status as TxStatus) || 'uncleared'
  if (prevStatus === nextStatus) return

  updatingIds[id] = true
  tx.status = nextStatus

  try {
    await updateTransaction(id, { status: nextStatus })
    await refreshLedger()
    showSnackbar('Status da movimentação atualizado.', 'status')
  } catch (err: any) {
    tx.status = prevStatus
    showSnackbar(err?.message ?? 'Erro ao atualizar status.', 'alert')
  } finally {
    updatingIds[id] = false
  }
}

async function handleApplyFilters() {
  await fetchAuditTransactions()
}

async function handleClearFilters() {
  resetFilters()
  selectedIds.value = []
  if (route.query.conta) {
    await navigateTo('/movimentacoes', { replace: true })
  }
  await fetchAuditTransactions()
}

watch(
  () => route.query.conta,
  async (contaId) => {
    filters.value.accountId = typeof contaId === 'string' ? contaId : ''
    selectedIds.value = []
    await fetchAuditTransactions()
  },
  { immediate: true },
)

onMounted(async () => {
  if (accounts.value.length === 0) {
    await loadAccounts()
  }
  await loadCategories()
})
</script>

<template>
  <main class="transactions-page">
    <header class="page-header">
      <div>
        <h1>Transações</h1>
        <p class="page-subtitle">Lançamentos, auditoria, filtros e conferência por conta.</p>
      </div>

      <div class="page-actions">
        <button
          v-if="selectedIds.length > 0"
          type="button"
          class="btn-danger"
          :disabled="deletingBatch"
          @click="openDeleteSelected"
        >
          Excluir selecionadas ({{ selectedIds.length }})
        </button>
        <button type="button" class="btn-primary" @click="openCreateDialog('expense')">
          Nova movimentação
        </button>
      </div>
    </header>

    <details
      class="filters-card"
      :open="filtersOpen"
      @toggle="filtersOpen = ($event.target as HTMLDetailsElement).open"
    >
      <summary class="filters-summary">
        <span class="filters-summary__title">
          <span class="material-symbols-outlined is-sm" aria-hidden="true">filter_list</span>
          <span>Filtros</span>
          <span v-if="activeFiltersCount > 0" class="filters-badge tabular-nums">
            {{ activeFiltersCount }}
          </span>
        </span>
        <span class="material-symbols-outlined is-sm filters-chevron" aria-hidden="true">
          expand_more
        </span>
      </summary>

      <form class="filters-grid" aria-label="Filtros de transações" @submit.prevent="handleApplyFilters">
        <label class="field">
          <span>Conta</span>
          <select v-model="filters.accountId">
            <option value="">Todas as contas</option>
            <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
              {{ acc.name }}
            </option>
          </select>
        </label>

        <label class="field">
          <span>Status</span>
          <select v-model="filters.status">
            <option value="">Todos</option>
            <option value="uncleared">Não conferido</option>
            <option value="cleared">Conferido</option>
            <option value="reconciled">Reconciliado</option>
          </select>
        </label>

        <label class="field">
          <span>De</span>
          <input v-model="filters.dateFrom" type="date">
        </label>

        <label class="field">
          <span>Até</span>
          <input v-model="filters.dateTo" type="date">
        </label>

        <label class="field field-search">
          <span>Buscar favorecido ou observação</span>
          <input
            v-model="filters.search"
            type="search"
            placeholder="Ex.: mercado, Pix, aluguel..."
          >
        </label>

        <div class="filters-actions">
          <button type="button" :disabled="loading" @click="handleClearFilters">Limpar</button>
          <button type="submit" class="btn-primary" :disabled="loading">Aplicar</button>
        </div>
      </form>
    </details>

    <section class="summary-strip" aria-label="Resumo das movimentações filtradas">
      <article class="summary-card">
        <span class="summary-label">Registros</span>
        <strong class="summary-value tabular-nums">{{ summary.count }}</strong>
      </article>
      <article class="summary-card">
        <span class="summary-label">Entradas</span>
        <strong class="summary-value tabular-nums is-positive">{{ formatCentsToBrl(summary.inflow) }}</strong>
      </article>
      <article class="summary-card">
        <span class="summary-label">Saídas</span>
        <strong class="summary-value tabular-nums is-negative">{{ formatCentsToBrl(summary.outflow) }}</strong>
      </article>
      <article class="summary-card">
        <span class="summary-label">Saldo líquido</span>
        <strong class="summary-value tabular-nums" :class="{ 'is-negative': summary.net < 0 }">
          {{ formatCentsToBrl(summary.net) }}
        </strong>
      </article>
    </section>

    <p v-if="errorMessage" role="alert" class="error-banner">{{ errorMessage }}</p>
    <p v-if="loading" role="status" class="status-text">Carregando transações...</p>

    <section class="table-section" aria-labelledby="lista-transacoes">
      <h2 id="lista-transacoes" class="sr-only">Lista de transações</h2>

      <p v-if="!loading && rows.length === 0" class="empty-state">
        Nenhuma transação encontrada para os filtros selecionados.
      </p>

      <div v-else class="table-wrap">
        <table class="tx-table">
          <thead>
            <tr>
              <th class="check-col">
                <input
                  type="checkbox"
                  aria-label="Selecionar todas as transações visíveis"
                  :checked="allVisibleSelected"
                  @change="toggleSelectAll(($event.target as HTMLInputElement).checked)"
                >
              </th>
              <th>Data</th>
              <th>Conta</th>
              <th>Favorecido</th>
              <th>Observação</th>
              <th>Valor</th>
              <th>Status</th>
              <th>Tipo</th>
              <th class="actions-col">Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tx in rows" :key="resolveTxId(tx)">
              <td class="check-col">
                <input
                  type="checkbox"
                  :aria-label="`Selecionar movimentação ${tx.payee || tx.date}`"
                  :checked="selectedIds.includes(resolveTxId(tx))"
                  @change="toggleSelectTx(resolveTxId(tx), ($event.target as HTMLInputElement).checked)"
                >
              </td>
              <td class="tabular-nums">
                <div>{{ tx.date }}</div>
                <small
                  v-if="tx.effective_date && String(tx.effective_date).slice(0, 10) !== String(tx.date ?? '').slice(0, 10)"
                  class="effective-date-hint"
                  :title="`No orçamento entra em ${String(tx.effective_date).slice(0, 10)}`"
                >
                  Orç.: {{ String(tx.effective_date).slice(0, 10) }}
                </small>
              </td>
              <td>{{ accountNameById.get(String(tx.account_id ?? '')) ?? tx.account_name ?? '—' }}</td>
              <td>{{ tx.payee || '—' }}</td>
              <td class="memo-cell">{{ tx.memo || '—' }}</td>
              <td class="tabular-nums" :class="{ 'is-negative': resolveTxAmountCents(tx) < 0 }">
                {{ formatCentsToBrl(resolveTxAmountCents(tx)) }}
              </td>
              <td>
                <select
                  :aria-label="`Status de ${tx.payee || tx.date}`"
                  :value="tx.status || 'uncleared'"
                  :disabled="Boolean(updatingIds[resolveTxId(tx)])"
                  @change="handleStatusChange(tx, ($event.target as HTMLSelectElement).value as TxStatus)"
                >
                  <option value="uncleared">Não conferido</option>
                  <option value="cleared">Conferido</option>
                  <option value="reconciled">Reconciliado</option>
                </select>
              </td>
              <td>{{ isTxTransfer(tx) ? 'Transferência' : resolveTxAmountCents(tx) >= 0 ? 'Entrada' : 'Saída' }}</td>
              <td class="actions-col row-actions">
                <button
                  type="button"
                  class="btn-compact"
                  :disabled="Boolean(updatingIds[resolveTxId(tx)]) || deletingBatch"
                  @click="openEditDialog(tx)"
                >
                  Editar
                </button>
                <button
                  type="button"
                  class="btn-danger btn-compact"
                  :disabled="Boolean(updatingIds[resolveTxId(tx)]) || deletingBatch"
                  @click="openDeleteSingle(tx)"
                >
                  Excluir
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Nova movimentação -->
    <dialog ref="createDialog" class="orc-dialog orc-dialog--wide" aria-labelledby="create-tx-dialog-title">
      <h2 id="create-tx-dialog-title">Nova movimentação</h2>
      <p v-if="createError" role="alert" class="dialog-error">{{ createError }}</p>

      <form class="tx-form-grid" novalidate @submit.prevent="handleCreateTransaction">
        <div class="direction-tabs direction-tabs--3 field--full" role="tablist" aria-label="Tipo de movimentação">
          <button
            type="button"
            role="tab"
            class="direction-tab"
            :class="{ 'is-active is-outflow': txForm.kind === 'expense' }"
            :aria-selected="txForm.kind === 'expense'"
            @click="txForm.kind = 'expense'"
          >
            Saída
          </button>
          <button
            type="button"
            role="tab"
            class="direction-tab"
            :class="{ 'is-active is-inflow': txForm.kind === 'income' }"
            :aria-selected="txForm.kind === 'income'"
            @click="txForm.kind = 'income'"
          >
            Entrada
          </button>
          <button
            type="button"
            role="tab"
            class="direction-tab"
            :class="{ 'is-active': txForm.kind === 'transfer' }"
            :aria-selected="txForm.kind === 'transfer'"
            @click="txForm.kind = 'transfer'"
          >
            Transferência
          </button>
        </div>

        <div class="money-hero-row field--full">
          <label for="ctx-amount" class="sr-only">Valor</label>
          <span
            class="money-field money-field--hero"
            :class="{
              'money-field--outflow': txForm.kind === 'expense',
              'money-field--inflow': txForm.kind === 'income',
            }"
          >
            <input
              id="ctx-amount"
              :value="txForm.amountInput"
              type="text"
              inputmode="numeric"
              placeholder="0,00"
              @input="setTxAmountInput(($event.target as HTMLInputElement).value)"
            >
          </span>
        </div>

        <p class="field" :class="{ 'field--full': txForm.kind === 'income' }">
          <label for="ctx-account">{{ txForm.kind === 'transfer' ? 'Conta de origem' : 'Conta' }}</label>
          <select id="ctx-account" v-model="txForm.accountId" required>
            <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
              {{ acc.name }}
            </option>
          </select>
        </p>

        <p v-if="txForm.kind === 'transfer'" class="field">
          <label for="ctx-to-account">Conta de destino</label>
          <select id="ctx-to-account" v-model="txForm.toAccountId" required>
            <option
              v-for="acc in accounts"
              :key="acc.id"
              :value="acc.id"
              :disabled="acc.id === txForm.accountId"
            >
              {{ acc.name }}
            </option>
          </select>
        </p>

        <p v-if="txForm.kind === 'expense'" class="field">
          <label for="ctx-category">Categoria</label>
          <select id="ctx-category" v-model="txForm.categoryId">
            <option value="">Sem categoria</option>
            <option v-for="cat in categories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </p>

        <p class="field" :class="{ 'field--full': txForm.kind === 'transfer' }">
          <label for="ctx-date">Data</label>
          <input id="ctx-date" v-model="txForm.date" type="date" required>
        </p>

        <p v-if="txForm.kind !== 'transfer'" class="field">
          <label for="ctx-effective-date">Data efetiva</label>
          <input id="ctx-effective-date" v-model="createEffectiveDateModel" type="date">
        </p>

        <p v-if="txForm.kind !== 'transfer'" class="field field--full">
          <label for="ctx-payee">Favorecido / descrição</label>
          <input id="ctx-payee" v-model="txForm.payee" type="text" placeholder="Ex.: Mercado, Salário, Pix...">
        </p>

        <p class="field field--full">
          <label for="ctx-memo">Observação</label>
          <input id="ctx-memo" v-model="txForm.memo" type="text" placeholder="Opcional">
        </p>

        <p v-if="txForm.kind !== 'transfer'" class="field field--full">
          <label for="ctx-status">Status</label>
          <select id="ctx-status" v-model="txForm.status">
            <option value="uncleared">Não conferido</option>
            <option value="cleared">Conferido</option>
            <option value="reconciled">Reconciliado</option>
          </select>
        </p>

        <menu class="dialog-actions field--full">
          <button type="button" :disabled="creatingTx" @click="closeCreateDialog">
            Cancelar
          </button>
          <button type="submit" class="btn-primary" :disabled="creatingTx">
            {{ creatingTx ? 'Salvando...' : 'Salvar' }}
          </button>
        </menu>
      </form>
    </dialog>

    <!-- Editar movimentação -->
    <dialog ref="editDialog" class="orc-dialog orc-dialog--wide" aria-labelledby="edit-tx-dialog-title">
      <h2 id="edit-tx-dialog-title">Editar movimentação</h2>
      <p v-if="editError" role="alert" class="dialog-error">{{ editError }}</p>

      <form class="tx-form-grid" novalidate @submit.prevent="handleUpdateTransaction">
        <p v-if="editForm.isTransfer" class="dialog-note field--full">
          Transferências permitem ajustar data, observação e status. Para alterar conta ou valor, exclua e lance novamente.
        </p>

        <template v-if="!editForm.isTransfer">
          <div class="direction-tabs field--full" role="tablist" aria-label="Direção do lançamento">
            <button
              type="button"
              role="tab"
              class="direction-tab"
              :class="{ 'is-active is-outflow': !editForm.isIncome }"
              :aria-selected="!editForm.isIncome"
              @click="editForm.isIncome = false"
            >
              Saída
            </button>
            <button
              type="button"
              role="tab"
              class="direction-tab"
              :class="{ 'is-active is-inflow': editForm.isIncome }"
              :aria-selected="editForm.isIncome"
              @click="editForm.isIncome = true; editForm.categoryId = ''"
            >
              Entrada
            </button>
          </div>

          <div class="money-hero-row field--full">
            <label for="etx-amount" class="sr-only">Valor</label>
            <span
              class="money-field money-field--hero"
              :class="editForm.isIncome ? 'money-field--inflow' : 'money-field--outflow'"
            >
              <input
                id="etx-amount"
                :value="editForm.amountInput"
                type="text"
                inputmode="numeric"
                placeholder="0,00"
                @input="setEditAmountInput(($event.target as HTMLInputElement).value)"
              >
            </span>
          </div>

          <p class="field" :class="{ 'field--full': editForm.isIncome }">
            <label for="etx-account">Conta</label>
            <select id="etx-account" v-model="editForm.accountId" required>
              <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
                {{ acc.name }}
              </option>
            </select>
          </p>

          <p v-if="!editForm.isIncome" class="field">
            <label for="etx-category">Categoria</label>
            <select id="etx-category" v-model="editForm.categoryId">
              <option value="">Sem categoria</option>
              <option v-for="cat in categories" :key="cat.id" :value="cat.id">
                {{ cat.name }}
              </option>
            </select>
          </p>
        </template>

        <p class="field">
          <label for="etx-date">Data</label>
          <input id="etx-date" v-model="editForm.date" type="date" required>
        </p>

        <p class="field">
          <label for="etx-effective-date">Data efetiva</label>
          <input id="etx-effective-date" v-model="editEffectiveDateModel" type="date">
        </p>

        <p v-if="!editForm.isTransfer" class="field field--full">
          <label for="etx-payee">Favorecido / descrição</label>
          <input id="etx-payee" v-model="editForm.payee" type="text" placeholder="Ex.: Mercado, Salário, Pix...">
        </p>

        <p class="field field--full">
          <label for="etx-memo">Observação</label>
          <input id="etx-memo" v-model="editForm.memo" type="text" placeholder="Opcional">
        </p>

        <p class="field field--full">
          <label for="etx-status">Status</label>
          <select id="etx-status" v-model="editForm.status">
            <option value="uncleared">Não conferido</option>
            <option value="cleared">Conferido</option>
            <option value="reconciled">Reconciliado</option>
          </select>
        </p>

        <menu class="dialog-actions field--full">
          <button type="button" :disabled="editingTx" @click="closeEditDialog">
            Cancelar
          </button>
          <button type="submit" class="btn-primary" :disabled="editingTx">
            {{ editingTx ? 'Salvando...' : 'Salvar alterações' }}
          </button>
        </menu>
      </form>
    </dialog>

    <!-- Excluir -->
    <dialog ref="deleteDialog" class="orc-dialog" aria-labelledby="delete-tx-dialog-title">
      <h2 id="delete-tx-dialog-title">
        {{ pendingDeleteTargets.length === 1 ? 'Excluir movimentação' : 'Excluir movimentações' }}
      </h2>

      <form method="dialog" @submit.prevent="confirmDeleteTransactions">
        <p v-if="pendingDeleteTargets.length === 1" class="dialog-copy">
          Deseja excluir <strong>{{ pendingDeleteTargets[0]?.payee || 'movimentação' }}</strong>
          ({{ pendingDeleteTargets[0]?.date }} ·
          {{ formatCentsToBrl(resolveTxAmountCents(pendingDeleteTargets[0]!)) }})?
        </p>
        <p v-else class="dialog-copy">
          Deseja excluir <strong>{{ pendingDeleteTargets.length }}</strong> movimentações selecionadas?
        </p>

        <p v-if="pendingDeleteTargets.some(isTxTransfer)" class="dialog-note">
          Transferências vinculadas também terão o lançamento espelhado removido para manter os saldos consistentes.
        </p>

        <p v-if="deleteError" role="alert" class="dialog-error">{{ deleteError }}</p>

        <menu class="dialog-actions">
          <button type="button" :disabled="deletingBatch" @click="closeDeleteDialog">
            Cancelar
          </button>
          <button type="submit" class="btn-danger" :disabled="deletingBatch">
            {{ deletingBatch ? 'Excluindo...' : 'Confirmar exclusão' }}
          </button>
        </menu>
      </form>
    </dialog>

    <OrcSnackbar
      :message="snackbarMessage"
      :kind="snackbarKind"
      :action-key="snackbarActionKey"
      @dismiss="clearSnackbar"
    />
  </main>
</template>

<style scoped>
.transactions-page {
  flex: 1 0 auto;
  min-height: calc(100dvh - var(--app-header-height));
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

.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem;
  background-color: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.page-subtitle,
.status-text,
.empty-state {
  color: var(--color-text-muted);
  font-size: 0.88rem;
}

.page-actions,
.filters-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.filters-card,
.summary-card,
.table-wrap {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
}

.filters-card {
  margin: 0 0.5rem;
  overflow: hidden;
}

.filters-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.65rem 0.85rem;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.filters-summary::-webkit-details-marker {
  display: none;
}

.filters-summary__title {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.filters-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  background: var(--color-text);
  color: var(--color-surface);
  font-size: 0.72rem;
  font-weight: 600;
}

.filters-chevron {
  transition: transform 0.18s ease;
}

.filters-card[open] .filters-chevron {
  transform: rotate(180deg);
}

.filters-grid {
  padding: 0.75rem 0.85rem 0.85rem;
  border-top: 1px solid var(--color-border);
}

.field {
  display: grid;
  gap: 0.35rem;
  margin: 0;
  font-size: 0.82rem;
  color: var(--color-text-muted);
}

.field-search {
  grid-column: span 2;
}

.filters-actions {
  justify-content: flex-end;
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
  padding: 0 0.5rem;
  min-width: 0;
}

.summary-card {
  display: grid;
  gap: 0.2rem;
  padding: 0.5rem;
  min-width: 0;
}

.summary-label {
  font-size: 0.78rem;
  color: var(--color-text-muted);
}

.summary-value {
  font-size: clamp(0.98rem, 2.8vw, 1.15rem);
  font-weight: 700;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.is-positive {
  color: var(--status-green-text);
}

.is-negative {
  color: var(--status-red-text);
}

.error-banner {
  margin: 0 0.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--status-red-text, currentColor);
  border-radius: var(--radius-md);
  color: var(--status-red-text, inherit);
}

.status-text,
.empty-state {
  padding: 0 0.5rem;
}

.table-section {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  padding: 0 0.5rem 1rem;
  box-sizing: border-box;
}

.table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scroll-padding-inline-start: 0;
}

.tx-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.tx-table th,
.tx-table td {
  padding: 0.65rem 0.8rem;
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  white-space: nowrap;
}

.tx-table th {
  font-size: 0.78rem;
  color: var(--color-text-muted);
  background-color: var(--color-surface-muted);
}

.tx-table tbody tr:last-child td {
  border-bottom: 0;
}

.check-col {
  width: 2.5rem;
}

.actions-col {
  text-align: right;
}

.row-actions {
  display: inline-flex;
  gap: 0.35rem;
  justify-content: flex-end;
}

.btn-compact {
  min-height: unset;
  padding: 0.35rem 0.65rem;
  font-size: 0.8rem;
}

.memo-cell {
  max-width: 18rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

.effective-date-hint {
  display: block;
  font-size: 0.72rem;
  color: var(--color-text-muted);
}

/* Dialogs alinhados ao index / OrcBudgetDialogs */
.orc-dialog {
  width: min(32rem, calc(100vw - 2rem));
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 1.25rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.orc-dialog--wide {
  width: min(44rem, calc(100vw - 2rem));
}

.orc-dialog::backdrop {
  background: oklch(0% 0 0 / 0.55);
}

.tx-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
  margin-top: 0.75rem;
}

.field--full {
  grid-column: 1 / -1;
}

.direction-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg, var(--color-surface));
}

.direction-tabs--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.direction-tab {
  padding: 0.45rem 0.75rem;
  border: 0;
  border-radius: calc(var(--radius-md) - 2px);
  background: transparent;
  color: var(--color-text-muted);
  font-weight: 600;
  cursor: pointer;
}

.direction-tab.is-active {
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: 0 1px 2px oklch(0% 0 0 / 0.08);
}

.direction-tab.is-outflow {
  color: var(--status-red-text);
}

.direction-tab.is-inflow {
  color: var(--status-green-text);
}

.money-hero-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.money-field {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 100%;
  border: 0;
  border-radius: var(--radius-md);
  font-weight: 400;
}

.money-field::before {
  content: 'R$';
  padding-left: 0;
  font-variant-numeric: tabular-nums;
  color: color-mix(in oklch, var(--color-text) 55%, transparent);
  user-select: none;
  white-space: nowrap;
}

.money-field input {
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  outline: none;
}

.money-field input::placeholder {
  color: color-mix(in oklch, var(--color-text) 30%, transparent);
}

.money-field--hero::before {
  font-size: 2rem;
  font-weight: 400;
}

.money-field--hero input {
  padding-left: 0.5rem;
  font-size: 2rem;
  line-height: 1.5;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.money-field--outflow::before {
  content: '- R$';
  color: var(--status-red-text);
}

.money-field--outflow input {
  color: var(--status-red-text);
}

.money-field--inflow::before {
  content: 'R$';
  color: var(--status-green-text);
}

.money-field--inflow input {
  color: var(--status-green-text);
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0.25rem 0 0;
  padding: 1rem 0 0;
  border-top: 1px solid var(--color-border);
}

.dialog-error {
  margin-top: 0.5rem;
  color: var(--status-red-text);
  font-size: 0.88rem;
}

.dialog-copy,
.dialog-note {
  font-size: 0.9rem;
  color: var(--color-text-muted);
}

.dialog-note {
  margin: 0;
  font-size: 0.82rem;
}

@media (max-width: 720px) {
  .page-header {
    align-items: stretch;
    padding: 0.75rem;
  }

  .page-actions {
    width: 100%;
  }

  .page-actions > button {
    flex: 1 1 100%;
  }

  .filters-card {
    margin: 0;
    border-radius: 0;
    border-inline: 0;
  }

  .summary-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 0;
  }

  .summary-card {
    border-radius: 0;
    border-inline: 0;
  }

  .table-section {
    padding: 0 0 1rem;
  }

  .table-wrap {
    border-radius: 0;
    border-inline: 0;
  }

  .tx-table th:first-child,
  .tx-table td:first-child {
    position: sticky;
    left: 0;
    z-index: 1;
    background-color: var(--color-surface);
  }

  .tx-table th:first-child {
    background-color: var(--color-surface-muted);
  }
}

@media (max-width: 520px) {
  .tx-form-grid {
    grid-template-columns: 1fr;
  }
}
</style>