<script setup lang="ts">
import type { OrcAccountItem } from '~/components/shared/OrcSidebarHeader.vue'

const supabase = useSupabaseClient()
const user = useSupabaseUser()

type AccountType = 'checking' | 'savings' | 'credit_card' | 'cash' | 'investment'
const { isDark, setTheme, loadTheme } = useOrcTheme()

const mobileOpen = ref(false)
const sidebarCollapsed = ref(false)
const accounts = ref<OrcAccountItem[]>([])

const createAccountDialog = ref<HTMLDialogElement | null>(null)
const newAccountName = ref('')
const newAccountType = ref<AccountType>('checking')
const newAccountBalance = ref('0')
const creatingAccount = ref(false)
const createAccountError = ref('')

watch(sidebarCollapsed, (val) => {
  if (import.meta.client) {
    localStorage.setItem('orc-sidebar-collapsed', val ? '1' : '0')
  }
})

function openCreateAccountDialog() {
  createAccountError.value = ''
  newAccountName.value = ''
  newAccountType.value = 'checking'
  newAccountBalance.value = '0'
  createAccountDialog.value?.showModal()
}

async function submitNewAccount() {
  if (!newAccountName.value.trim()) {
    createAccountError.value = 'Informe o nome da conta.'
    return
  }

  creatingAccount.value = true
  createAccountError.value = ''

  try {
    const balanceCents = Math.round(Number(newAccountBalance.value.replace(',', '.')) * 100) || 0
    const nextSortOrder = accounts.value.length

    // Busca o budget_id ativo do usuário (ajuste se já tiver um composable/estado para isso)
    const { data: budgetRow, error: budgetError } = await supabase
      .from('budgets')
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1)
      .single()

    if (budgetError || !budgetRow?.id) {
      createAccountError.value = 'Não foi possível localizar o orçamento ativo.'
      return
    }

    type AccountType = 'checking' | 'savings' | 'credit_card' | 'cash' | 'investment'

    const rawType = String(newAccountType.value)
    const normalizedType: AccountType =
      rawType === 'credit' ? 'credit_card' : (rawType as AccountType)

    const { error } = await supabase.from('accounts').insert({
      budget_id: budgetRow.id,
      name: newAccountName.value.trim(),
      type: normalizedType,
      opening_balance: balanceCents,
      sort_order: nextSortOrder,
    })

    if (error) {
      createAccountError.value = error.message
      return
    }

    await loadAccounts()
    createAccountDialog.value?.close()
  } finally {
    creatingAccount.value = false
  }
}

async function loadAccounts() {
  const [{ data: accData, error: accError }, { data: txData, error: txError }] =
    await Promise.all([
      supabase.from('accounts').select('*'),
      supabase.from('transactions').select('account_id, amount, status'),
    ])

  if (accError || txError) {
    console.error('[Sidebar] Erro ao carregar contas/transações:', accError || txError)
    return
  }

  const txTotals = new Map<string, number>()
  const rowsTx = Array.isArray(txData) ? (txData as Array<Record<string, unknown>>) : []

  for (const tx of rowsTx) {
    const accountId = String(tx.account_id ?? '')
    if (!accountId) continue
    // Se quiser somar apenas lançamentos conferidos, descomente a linha abaixo:
    // if (String(tx.status ?? '').toLowerCase() !== 'cleared') continue
    const rawAmount = Number(tx.amount ?? 0)
    txTotals.set(accountId, (txTotals.get(accountId) ?? 0) + rawAmount)
  }

  const rowsAcc = Array.isArray(accData) ? (accData as Array<Record<string, unknown>>) : []
  accounts.value = rowsAcc
    .map((row) => {
      const id = String(row.id ?? '')
      const opening = Number(row.opening_balance ?? 0)
      const balanceCents = opening + (txTotals.get(id) ?? 0)
      return {
        id,
        name: String(row.name ?? ''),
        type: String(row.type ?? 'checking'),
        balance_cents: balanceCents,
        balance: balanceCents,
        sort_order: Number(row.sort_order ?? 0),
      }
    })
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
}

async function handleReorderAccounts(orderedIds: string[]) {
  const byId = new Map(accounts.value.map((a) => [a.id, a]))
  const nextAccounts: OrcAccountItem[] = []

  orderedIds.forEach((id, idx) => {
    const acc = byId.get(id)
    if (acc) {
      nextAccounts.push({ ...acc, sort_order: idx })
    }
  })

  accounts.value = nextAccounts

  await Promise.all(
    orderedIds.map((id, idx) =>
      supabase.from('accounts').update({ sort_order: idx }).eq('id', id),
    ),
  )
}

async function handleSignOut() {
  await supabase.auth.signOut()
  await navigateTo('/login')
}

onMounted(async () => {
  loadTheme()
  sidebarCollapsed.value = localStorage.getItem('orc-sidebar-collapsed') === '1'
  await loadAccounts()
})

</script>

<template>
  <div class="app-shell" :class="{ 'is-collapsed': sidebarCollapsed }">
    <OrcSidebarHeader
      :model-value-dark="isDark"
      v-model:mobile-open="mobileOpen"
      v-model:collapsed="sidebarCollapsed"
      :accounts="accounts"
      :user-email="user?.email"
      @update:model-value-dark="(val: boolean) => setTheme(val ? 'dark' : 'light')"
      @create-account="openCreateAccountDialog"
      @select-account="(id: string) => navigateTo(`/contas?conta=${id}`)"
      @reorder-accounts="handleReorderAccounts"
      @sign-out="handleSignOut"
    />

    <div class="app-content">
      <slot />
    </div>

    <dialog ref="createAccountDialog" aria-labelledby="create-account-title">
      <h2 id="create-account-title">Nova conta</h2>
      <form method="dialog" @submit.prevent="submitNewAccount">
        <p v-if="createAccountError" role="alert">{{ createAccountError }}</p>

        <p>
          <label for="orc-new-account-name">Nome</label>
          <input id="orc-new-account-name" v-model="newAccountName" type="text" required />
        </p>

        <p>
          <label for="orc-new-account-type">Tipo</label>
          <select id="orc-new-account-type" v-model="newAccountType">
            <option value="checking">Conta corrente</option>
            <option value="savings">Poupança / Reserva</option>
            <option value="credit">Cartão de crédito</option>
            <option value="investment">Investimentos</option>
            <option value="cash">Dinheiro</option>
          </select>
        </p>

        <p>
          <label for="orc-new-account-balance">Saldo inicial (R$)</label>
          <input
            id="orc-new-account-balance"
            v-model="newAccountBalance"
            type="text"
            inputmode="decimal"
          />
        </p>

        <menu>
          <button type="button" :disabled="creatingAccount" @click="createAccountDialog?.close()">
            Cancelar
          </button>
          <button type="submit" :disabled="creatingAccount">
            {{ creatingAccount ? 'Salvando...' : 'Criar conta' }}
          </button>
        </menu>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-columns: 17.5rem minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100dvh;
  overflow: hidden;
  transition: grid-template-columns 180ms ease;
}

.app-shell.is-collapsed {
  grid-template-columns: 4.25rem minmax(0, 1fr);
}

.app-content {
  background-color: var(--color-surface);
  align-self: stretch;
  min-width: 0;
  min-height: 0;
  height: 100%;
  max-width: 100%;
  overflow: hidden;
}

@media (max-width: 900px) {
  .app-shell,
  .app-shell.is-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>