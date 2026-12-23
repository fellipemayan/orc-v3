<script setup lang="ts">
import { digitsToSignedCents, formatCentsInput } from '~/utils/currency'
import type { TxStatus } from '~/composables/useOrcAccountsLedger'

type TxDirection = 'outflow' | 'inflow'

export interface TxFormState {
  accountId: string
  categoryId: string
  date: string
  payee: string
  memo: string
  direction: TxDirection
  amountCents: number
  amountInput: string
  status: TxStatus
}

defineProps<{
  accounts: Array<Record<string, any>>
  categories?: Array<{ id: string; name: string }>
  canSubmitTx: boolean
  canSubmitEditTx: boolean
  transactionDialogError: string
  editTransactionDialogError: string
  deleteTransactionDialogError: string
  newTx: TxFormState
  editTx: TxFormState & { id: string }
  deleteTxState: { id: string; label: string }
}>()

const emit = defineEmits<{
  'create-tx': []
  'update-tx': []
  'delete-tx': []
}>()

const transactionDialog = ref<HTMLDialogElement | null>(null)
const editTransactionDialog = ref<HTMLDialogElement | null>(null)
const deleteTransactionDialog = ref<HTMLDialogElement | null>(null)

function bindCurrency(
  raw: string,
  apply: (cents: number, formatted: string) => void,
) {
  const next = digitsToSignedCents(raw, false)
  apply(next, formatCentsInput(next, false))
}

defineExpose({
  openCreate: () => transactionDialog.value?.showModal(),
  closeCreate: () => transactionDialog.value?.close(),
  openEdit: () => editTransactionDialog.value?.showModal(),
  closeEdit: () => editTransactionDialog.value?.close(),
  openDelete: () => deleteTransactionDialog.value?.showModal(),
  closeDelete: () => deleteTransactionDialog.value?.close(),
})
</script>

<template>
  <!-- Novo Lançamento -->
  <dialog ref="transactionDialog" class="orc-dialog" aria-labelledby="dialog-lancamento-titulo">
    <h2 id="dialog-lancamento-titulo">Novo lançamento</h2>
    <p v-if="transactionDialogError" class="dialog-error" role="alert">{{ transactionDialogError }}</p>
    <form novalidate @submit.prevent="emit('create-tx')">
      <fieldset class="field">
        <legend>Tipo de lançamento</legend>
        <label class="checkbox-row">
          <input v-model="newTx.direction" type="radio" value="outflow">
          Saída (pagamento / Pix enviado)
        </label>
        <label class="checkbox-row">
          <input v-model="newTx.direction" type="radio" value="inflow">
          Entrada (recebimento / reembolso)
        </label>
      </fieldset>

      <div class="field money-hero-block">
        <label for="tx-amount">Valor</label>
        <span class="money-field money-field--hero">
          <input
            id="tx-amount"
            :value="newTx.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, (c, f) => { newTx.amountCents = c; newTx.amountInput = f })"
          >
        </span>
      </div>

      <p class="field">
        <label for="tx-account">Conta</label>
        <select id="tx-account" v-model="newTx.accountId">
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
            {{ acc.name }}
          </option>
        </select>
      </p>

      <p class="field">
        <label for="tx-category">Categoria (opcional para receita/transferência)</label>
        <select v-if="categories && categories.length > 0" id="tx-category" v-model="newTx.categoryId">
          <option value="">Sem categoria</option>
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">
            {{ cat.name }}
          </option>
        </select>
        <input v-else id="tx-category" v-model="newTx.categoryId" type="text" placeholder="ID da categoria">
      </p>

      <p class="field">
        <label for="tx-date">Data</label>
        <input id="tx-date" v-model="newTx.date" type="date">
      </p>

      <p class="field">
        <label for="tx-payee">Favorecido / descrição</label>
        <input id="tx-payee" v-model="newTx.payee" type="text">
      </p>

      <p class="field">
        <label for="tx-memo">Observação</label>
        <input id="tx-memo" v-model="newTx.memo" type="text">
      </p>

      <p class="field">
        <label for="tx-status">Status</label>
        <select id="tx-status" v-model="newTx.status">
          <option value="uncleared">Não conferido</option>
          <option value="cleared">Conferido</option>
          <option value="reconciled">Reconciliado</option>
        </select>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="transactionDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitTx">Registrar lançamento</button>
      </menu>
    </form>
  </dialog>

  <!-- Editar Lançamento -->
  <dialog ref="editTransactionDialog" class="orc-dialog" aria-labelledby="dialog-editar-lancamento-titulo">
    <h2 id="dialog-editar-lancamento-titulo">Editar lançamento</h2>
    <p v-if="editTransactionDialogError" class="dialog-error" role="alert">{{ editTransactionDialogError }}</p>
    <form novalidate @submit.prevent="emit('update-tx')">
      <fieldset class="field">
        <legend>Tipo de lançamento</legend>
        <label class="checkbox-row">
          <input v-model="editTx.direction" type="radio" value="outflow">
          Saída (pagamento / Pix enviado)
        </label>
        <label class="checkbox-row">
          <input v-model="editTx.direction" type="radio" value="inflow">
          Entrada (recebimento / reembolso)
        </label>
      </fieldset>

      <div class="field money-hero-block">
        <label for="edit-tx-amount">Valor</label>
        <span class="money-field money-field--hero">
          <input
            id="edit-tx-amount"
            :value="editTx.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, (c, f) => { editTx.amountCents = c; editTx.amountInput = f })"
          >
        </span>
      </div>

      <p class="field">
        <label for="edit-tx-account">Conta</label>
        <select id="edit-tx-account" v-model="editTx.accountId">
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
            {{ acc.name }}
          </option>
        </select>
      </p>

      <p class="field">
        <label for="edit-tx-category">Categoria (opcional)</label>
        <select v-if="categories && categories.length > 0" id="edit-tx-category" v-model="editTx.categoryId">
          <option value="">Sem categoria</option>
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">
            {{ cat.name }}
          </option>
        </select>
        <input v-else id="edit-tx-category" v-model="editTx.categoryId" type="text" placeholder="ID da categoria">
      </p>

      <p class="field">
        <label for="edit-tx-date">Data</label>
        <input id="edit-tx-date" v-model="editTx.date" type="date">
      </p>

      <p class="field">
        <label for="edit-tx-payee">Favorecido / descrição</label>
        <input id="edit-tx-payee" v-model="editTx.payee" type="text">
      </p>

      <p class="field">
        <label for="edit-tx-memo">Observação</label>
        <input id="edit-tx-memo" v-model="editTx.memo" type="text">
      </p>

      <p class="field">
        <label for="edit-tx-status">Status</label>
        <select id="edit-tx-status" v-model="editTx.status">
          <option value="uncleared">Não conferido</option>
          <option value="cleared">Conferido</option>
          <option value="reconciled">Reconciliado</option>
        </select>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="editTransactionDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitEditTx">Salvar alterações</button>
      </menu>
    </form>
  </dialog>

  <!-- Excluir Lançamento -->
  <dialog ref="deleteTransactionDialog" class="orc-dialog" aria-labelledby="dialog-excluir-lancamento-titulo">
    <h2 id="dialog-excluir-lancamento-titulo">Excluir lançamento</h2>
    <p v-if="deleteTransactionDialogError" class="dialog-error" role="alert">{{ deleteTransactionDialogError }}</p>
    <p>Confirmar exclusão de <strong>{{ deleteTxState.label }}</strong>?</p>
    <menu class="dialog-actions">
      <button type="button" @click="deleteTransactionDialog?.close()">Cancelar</button>
      <button type="button" class="btn-danger" @click="emit('delete-tx')">Confirmar exclusão</button>
    </menu>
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
  padding-left: 0.9rem;
  font-size: 1.35rem;
  font-weight: 600;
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

.money-field--hero {
  border-color: var(--color-border-strong, var(--color-border));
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