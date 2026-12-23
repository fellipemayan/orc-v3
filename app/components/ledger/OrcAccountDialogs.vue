<script setup lang="ts">
import { digitsToSignedCents, formatCentsInput } from '~/utils/currency'
import type { AccountType } from '~/composables/useOrcAccountsLedger'

defineProps<{
  accounts: Array<Record<string, any>>
  canSubmitAccount: boolean
  canSubmitEditAccount: boolean
  canSubmitTransfer: boolean
  accountDialogError: string
  editAccountDialogError: string
  deleteAccountDialogError: string
  transferDialogError: string
  newAccount: {
    name: string
    type: AccountType
    openingCents: number
    openingInput: string
    isOnBudget: boolean
  }
  editAccount: {
    id: string
    name: string
    type: AccountType
    openingCents: number
    openingInput: string
    isOnBudget: boolean
  }
  deleteAccountState: {
    id: string
    name: string
  }
  transferForm: {
    fromAccountId: string
    toAccountId: string
    amountCents: number
    amountInput: string
    date: string
    memo: string
  }
}>()

const emit = defineEmits<{
  'create-account': []
  'update-account': []
  'delete-account': []
  'create-transfer': []
}>()

const accountDialog = ref<HTMLDialogElement | null>(null)
const editAccountDialog = ref<HTMLDialogElement | null>(null)
const deleteAccountDialog = ref<HTMLDialogElement | null>(null)
const transferDialog = ref<HTMLDialogElement | null>(null)

function bindCurrency(
  raw: string,
  allowNegative: boolean,
  apply: (cents: number, formatted: string) => void,
) {
  const next = digitsToSignedCents(raw, allowNegative)
  apply(next, formatCentsInput(next, allowNegative))
}

defineExpose({
  openAccount: () => accountDialog.value?.showModal(),
  closeAccount: () => accountDialog.value?.close(),
  openEditAccount: () => editAccountDialog.value?.showModal(),
  closeEditAccount: () => editAccountDialog.value?.close(),
  openDeleteAccount: () => deleteAccountDialog.value?.showModal(),
  closeDeleteAccount: () => deleteAccountDialog.value?.close(),
  openTransfer: () => transferDialog.value?.showModal(),
  closeTransfer: () => transferDialog.value?.close(),
})
</script>

<template>
  <!-- Nova Conta -->
  <dialog ref="accountDialog" class="orc-dialog" aria-labelledby="dialog-conta-titulo">
    <h2 id="dialog-conta-titulo">Nova conta</h2>
    <p v-if="accountDialogError" class="dialog-error" role="alert">{{ accountDialogError }}</p>
    <form novalidate @submit.prevent="emit('create-account')">
      <p class="field">
        <label for="acc-name">Nome</label>
        <input id="acc-name" v-model="newAccount.name" type="text">
      </p>

      <p class="field">
        <label for="acc-type">Tipo</label>
        <select id="acc-type" v-model="newAccount.type">
          <option value="checking">Conta corrente</option>
          <option value="savings">Poupança / reserva</option>
          <option value="credit_card">Cartão de crédito</option>
          <option value="cash">Dinheiro</option>
          <option value="investment">Investimento</option>
        </select>
      </p>

      <p class="field">
        <label for="acc-opening">Saldo inicial</label>
        <span class="money-field money-field--compact">
          <input
            id="acc-opening"
            :value="newAccount.openingInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, true, (c, f) => { newAccount.openingCents = c; newAccount.openingInput = f })"
          >
        </span>
      </p>

      <p class="field">
        <label class="checkbox-row">
          <input v-model="newAccount.isOnBudget" type="checkbox">
          Conta dentro do orçamento
        </label>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="accountDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitAccount">Criar conta</button>
      </menu>
    </form>
  </dialog>

  <!-- Editar Conta -->
  <dialog ref="editAccountDialog" class="orc-dialog" aria-labelledby="dialog-editar-conta-titulo">
    <h2 id="dialog-editar-conta-titulo">Editar conta</h2>
    <p v-if="editAccountDialogError" class="dialog-error" role="alert">{{ editAccountDialogError }}</p>
    <form novalidate @submit.prevent="emit('update-account')">
      <p class="field">
        <label for="edit-acc-name">Nome</label>
        <input id="edit-acc-name" v-model="editAccount.name" type="text">
      </p>

      <p class="field">
        <label for="edit-acc-type">Tipo</label>
        <select id="edit-acc-type" v-model="editAccount.type">
          <option value="checking">Conta corrente</option>
          <option value="savings">Poupança / reserva</option>
          <option value="credit_card">Cartão de crédito</option>
          <option value="cash">Dinheiro</option>
          <option value="investment">Investimento</option>
        </select>
      </p>

      <p class="field">
        <label for="edit-acc-opening">Saldo inicial</label>
        <span class="money-field money-field--compact">
          <input
            id="edit-acc-opening"
            :value="editAccount.openingInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, true, (c, f) => { editAccount.openingCents = c; editAccount.openingInput = f })"
          >
        </span>
      </p>

      <p class="field">
        <label class="checkbox-row">
          <input v-model="editAccount.isOnBudget" type="checkbox">
          Conta dentro do orçamento
        </label>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="editAccountDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitEditAccount">Salvar alterações</button>
      </menu>
    </form>
  </dialog>

  <!-- Excluir Conta -->
  <dialog ref="deleteAccountDialog" class="orc-dialog" aria-labelledby="dialog-excluir-conta-titulo">
    <h2 id="dialog-excluir-conta-titulo">Excluir conta</h2>
    <p v-if="deleteAccountDialogError" class="dialog-error" role="alert">{{ deleteAccountDialogError }}</p>
    <p>Confirmar exclusão da conta <strong>{{ deleteAccountState.name }}</strong>?</p>
    <menu class="dialog-actions">
      <button type="button" @click="deleteAccountDialog?.close()">Cancelar</button>
      <button type="button" class="btn-danger" @click="emit('delete-account')">Confirmar exclusão</button>
    </menu>
  </dialog>

  <!-- Nova Transferência -->
  <dialog ref="transferDialog" class="orc-dialog" aria-labelledby="dialog-transferencia-titulo">
    <h2 id="dialog-transferencia-titulo">Nova transferência</h2>
    <p v-if="transferDialogError" class="dialog-error" role="alert">{{ transferDialogError }}</p>
    <form novalidate @submit.prevent="emit('create-transfer')">
      <div class="field money-hero-block">
        <label for="tr-amount">Valor</label>
        <span class="money-field money-field--hero">
          <input
            id="tr-amount"
            :value="transferForm.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { transferForm.amountCents = c; transferForm.amountInput = f })"
          >
        </span>
      </div>

      <p class="field">
        <label for="tr-from">Conta de origem</label>
        <select id="tr-from" v-model="transferForm.fromAccountId">
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
            {{ acc.name }}
          </option>
        </select>
      </p>

      <p class="field">
        <label for="tr-to">Conta de destino</label>
        <select id="tr-to" v-model="transferForm.toAccountId">
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
            {{ acc.name }}
          </option>
        </select>
      </p>

      <p class="field">
        <label for="tr-date">Data</label>
        <input id="tr-date" v-model="transferForm.date" type="date">
      </p>

      <p class="field">
        <label for="tr-memo">Observação</label>
        <input id="tr-memo" v-model="transferForm.memo" type="text">
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="transferDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitTransfer">Transferir</button>
      </menu>
    </form>
  </dialog>
</template>

<style scoped>
.orc-dialog {
  width: min(32rem, calc(100vw - 2rem));
  padding: 1.25rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.orc-dialog::backdrop {
  background: oklch(0% 0 0 / 0.55);
}

.field {
  display: grid;
  gap: 0.35rem;
  margin: 0 0 0.85rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.money-hero-block {
  padding: 0.85rem 1rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: color-mix(in oklch, var(--color-surface) 92%, var(--color-text) 8%);
}

.money-field {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg, var(--color-surface));
}

.money-field::before {
  content: 'R$';
  padding-left: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: color-mix(in oklch, var(--color-text) 55%, transparent);
  user-select: none;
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

.money-field--compact::before {
  font-size: 0.95rem;
}

.money-field--compact input {
  padding: 0.55rem 0.7rem 0.55rem 0.4rem;
  font-size: 1rem;
}

.money-field--hero {
  border-color: var(--color-border-strong, var(--color-border));
}

.money-field--hero::before {
  padding-left: 0.9rem;
  font-size: 1.35rem;
  font-weight: 600;
}

.money-field--hero input {
  padding: 0.65rem 0.9rem 0.65rem 0.45rem;
  font-size: 2rem;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 1rem 0 0;
  padding: 0;
}

.dialog-error {
  color: var(--status-red-text);
}

.btn-danger {
  color: var(--status-red-text);
}
</style>