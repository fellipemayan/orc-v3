<script setup lang="ts">
useSeoMeta({
  title: 'Contas',
})

import { digitsToSignedCents, formatCentsInput, formatCentsToBrl } from '~/utils/currency'
import type { AccountRecord, AccountType } from '~/composables/useOrcAccountsLedger'
import OrcAccountDialogs from '~/components/ledger/OrcAccountDialogs.vue'

const {
  accounts,
  loading,
  getValidBudgetId,
  getBalanceForAccount,
  loadAccountsAndTransactions,
  initBudgetContext,
  createAccount,
  updateAccount,
  deleteAccount,
} = useOrcAccountsLedger()

const {
  message: snackbarMessage,
  kind: snackbarKind,
  undoAction: snackbarUndoAction,
  clear: clearSnackbar,
  triggerUndo: triggerSnackbarUndo,
} = useOrcSnackbar()

const snackbarUndoLabel = computed(() => snackbarUndoAction.value?.label ?? '')
const snackbarUndoDisabled = computed(() => !snackbarUndoAction.value)

const accountDialogError = ref('')
const editAccountDialogError = ref('')
const deleteAccountDialogError = ref('')

const dialogs = ref<InstanceType<typeof OrcAccountDialogs> | null>(null)

const newAccount = reactive({
  name: '',
  type: 'checking' as AccountType,
  openingCents: 0,
  openingInput: '0,00',
  isOnBudget: true,
})

const editAccount = reactive({
  id: '',
  name: '',
  type: 'checking' as AccountType,
  openingCents: 0,
  openingInput: '0,00',
  isOnBudget: true,
})

const transferForm = reactive({
  fromAccountId: '',
  toAccountId: '',
  amountCents: 0,
  amountInput: '0,00',
  date: '',
  memo: '',
})

const deleteAccountState = reactive({ id: '', name: '' })

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança / reserva',
  credit_card: 'Cartão de crédito',
  credit: 'Cartão de crédito',
  cash: 'Dinheiro',
  investment: 'Investimento',
}

function formatAccountType(type: unknown): string {
  const key = String(type ?? 'checking').toLowerCase()
  return ACCOUNT_TYPE_LABELS[key] ?? key
}

function setNewAccountOpening(raw: string) {
  const next = digitsToSignedCents(raw, true)
  newAccount.openingCents = next
  newAccount.openingInput = formatCentsInput(next, true)
}

function setEditAccountOpening(raw: string) {
  const next = digitsToSignedCents(raw, true)
  editAccount.openingCents = next
  editAccount.openingInput = formatCentsInput(next, true)
}

const canSubmitAccount = computed(() => Boolean(newAccount.name.trim()))
const canSubmitEditAccount = computed(() => Boolean(editAccount.name.trim()))

const totals = computed(() => {
  let opening = 0
  let current = 0
  let cleared = 0

  for (const acc of accounts.value) {
    const bal = getBalanceForAccount(acc)
    opening += bal.opening
    current += bal.current
    cleared += bal.cleared
  }

  return { opening, current, cleared }
})

function openAccountDialog() {
  accountDialogError.value = ''
  if (!getValidBudgetId()) return
  newAccount.name = ''
  newAccount.type = 'checking'
  newAccount.openingCents = 0
  newAccount.openingInput = '0,00'
  newAccount.isOnBudget = true
  dialogs.value?.openAccount()
}

function openEditAccountDialog(acc: AccountRecord) {
  editAccountDialogError.value = ''
  const opening = Number(acc.opening_balance ?? 0)
  editAccount.id = String(acc.id ?? '')
  editAccount.name = String(acc.name ?? '')
  editAccount.type = (acc.type as AccountType) || 'checking'
  editAccount.openingCents = opening
  editAccount.openingInput = formatCentsInput(opening, true)
  editAccount.isOnBudget = Boolean(acc.is_on_budget)
  dialogs.value?.openEditAccount()
}

function openDeleteAccountDialog(acc: AccountRecord) {
  deleteAccountDialogError.value = ''
  deleteAccountState.id = String(acc.id ?? '')
  deleteAccountState.name = String(acc.name ?? '')
  dialogs.value?.openDeleteAccount()
}

async function handleCreateAccount() {
  accountDialogError.value = ''
  if (!canSubmitAccount.value) return
  try {
    const ok = await createAccount({
      name: newAccount.name,
      type: newAccount.type,
      openingBalanceCents: newAccount.openingCents,
      isOnBudget: newAccount.isOnBudget,
    })
    if (!ok) return
    newAccount.name = ''
    newAccount.openingCents = 0
    newAccount.openingInput = '0,00'
    newAccount.isOnBudget = true
    dialogs.value?.closeAccount()
  } catch (err: any) {
    accountDialogError.value = err?.message ?? 'Erro ao criar conta.'
  }
}

async function handleUpdateAccount() {
  editAccountDialogError.value = ''
  if (!canSubmitEditAccount.value) return
  try {
    const ok = await updateAccount(editAccount.id, {
      name: editAccount.name,
      type: editAccount.type,
      openingBalanceCents: editAccount.openingCents,
      isOnBudget: editAccount.isOnBudget,
    })
    if (!ok) return
    dialogs.value?.closeEditAccount()
  } catch (err: any) {
    editAccountDialogError.value = err?.message ?? 'Erro ao atualizar conta.'
  }
}

async function handleDeleteAccount() {
  deleteAccountDialogError.value = ''
  try {
    const ok = await deleteAccount(deleteAccountState.id)
    if (!ok) return
    dialogs.value?.closeDeleteAccount()
  } catch (err: any) {
    deleteAccountDialogError.value = err?.message ?? 'Erro ao excluir conta.'
  }
}

onMounted(() => {
  initBudgetContext()
})
</script>

<template>
  <main class="accounts-page">
    <header class="page-header">
      <div>
        <h1>Contas</h1>
        <p class="page-subtitle">Saldos iniciais, atuais e conferidos por conta.</p>
      </div>

      <div class="page-actions">
        <button type="button" @click="openAccountDialog">Nova conta</button>
        <button
          type="button"
          :disabled="loading"
          @click="loadAccountsAndTransactions()"
        >
          Atualizar saldos
        </button>
      </div>
    </header>

    <section class="summary-strip" aria-label="Resumo de saldos">
      <article class="summary-card">
        <span class="summary-label">Saldo inicial</span>
        <strong class="summary-value tabular-nums">{{ formatCentsToBrl(totals.opening) }}</strong>
      </article>
      <article class="summary-card">
        <span class="summary-label">Saldo atual</span>
        <strong class="summary-value tabular-nums">{{ formatCentsToBrl(totals.current) }}</strong>
      </article>
      <article class="summary-card">
        <span class="summary-label">Conferido</span>
        <strong class="summary-value tabular-nums">{{ formatCentsToBrl(totals.cleared) }}</strong>
      </article>
    </section>

    <p v-if="loading" role="status" class="status-text">Carregando contas...</p>

    <section aria-labelledby="lista-contas" class="accounts-section">
      <h2 id="lista-contas" class="sr-only">Lista de contas</h2>

      <p v-if="!loading && accounts.length === 0" class="empty-state">
        Nenhuma conta cadastrada ainda.
      </p>

      <ul v-else class="accounts-list">
        <li v-for="acc in accounts" :key="acc.id" class="account-card">
          <div class="account-main">
            <strong class="account-name">{{ acc.name }}</strong>
            <span class="account-type">{{ formatAccountType(acc.type) }}</span>
          </div>

          <dl class="account-balances">
            <div>
              <dt>Inicial</dt>
              <dd class="tabular-nums">{{ formatCentsToBrl(getBalanceForAccount(acc).opening) }}</dd>
            </div>
            <div>
              <dt>Atual</dt>
              <dd class="tabular-nums is-strong">{{ formatCentsToBrl(getBalanceForAccount(acc).current) }}</dd>
            </div>
            <div>
              <dt>Conferido</dt>
              <dd class="tabular-nums">{{ formatCentsToBrl(getBalanceForAccount(acc).cleared) }}</dd>
            </div>
          </dl>

          <div class="account-actions">
            <button type="button" @click="openEditAccountDialog(acc)">Editar</button>
            <button type="button" class="btn-danger" @click="openDeleteAccountDialog(acc)">
              Excluir
            </button>
          </div>
        </li>
      </ul>
    </section>

    <OrcAccountDialogs
      ref="dialogs"
      :accounts="accounts"
      :new-account="newAccount"
      :edit-account="editAccount"
      :delete-account-state="deleteAccountState"
      :transfer-form="transferForm"
      :account-dialog-error="accountDialogError"
      :edit-account-dialog-error="editAccountDialogError"
      :delete-account-dialog-error="deleteAccountDialogError"
      :transfer-dialog-error="''"
      :can-submit-account="canSubmitAccount"
      :can-submit-edit-account="canSubmitEditAccount"
      :can-submit-transfer="false"
      @set-new-opening="setNewAccountOpening"
      @set-edit-opening="setEditAccountOpening"
      @set-transfer-amount="() => {}"
      @create-account="handleCreateAccount"
      @update-account="handleUpdateAccount"
      @delete-account="handleDeleteAccount"
      @create-transfer="() => {}"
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
.accounts-page {
  display: grid;
  gap: 1.25rem;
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
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.page-subtitle,
.status-text,
.empty-state {
  color: var(--color-text-muted);
  font-size: 0.9rem;
}

.page-actions,
.account-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem;
}

.summary-card {
  display: grid;
  gap: 0.25rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
}

.summary-label {
  font-size: 0.8rem;
  color: var(--color-text-muted);
}

.summary-value {
  font-size: 1.25rem;
}

.accounts-list {
  display: grid;
  gap: 0.75rem;
  list-style: none;
  padding: 0;
  margin: 0;
}

.account-card {
  display: grid;
  grid-template-columns: minmax(11rem, 1.4fr) repeat(3, minmax(7.5rem, 1fr)) auto;
  align-items: center;
  gap: 1rem;
  padding: 0.9rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
}

.account-main {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}

.account-type {
  font-size: 0.8rem;
  color: var(--color-text-muted);
}

.account-balances {
  display: contents;
}

.account-balances > div {
  display: grid;
  gap: 0.1rem;
}

.account-balances dt {
  font-size: 0.75rem;
  color: var(--color-text-muted);
}

.account-balances dd {
  margin: 0;
  font-size: 0.92rem;
}

.account-balances dd.is-strong {
  font-weight: 700;
}

@media (max-width: 900px) {
  .account-card {
    grid-template-columns: 1fr;
  }

  .account-balances {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }
}
</style>