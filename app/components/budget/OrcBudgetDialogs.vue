<script setup lang="ts">
import { digitsToSignedCents, formatCentsInput } from '~/utils/currency'
import type {
  CategoryKind,
  PropagationMode,
  RebalanceStrategy,
  TxDirection,
} from '~/composables/useOrcBudgetPlan'

const props = defineProps<{
  groups: Array<{ id: string; name: string }>
  categories: Array<{ id: string; group_id: string; name: string; kind?: CategoryKind }>
  accounts: Array<Record<string, any>>
  effectiveGoalMonths: number
  selectedQuickTxCategory: { id: string; kind?: CategoryKind } | null
  transferDestinationAccounts: Array<Record<string, any>>

  canSubmitGroup: boolean
  canSubmitCategoryMeta: boolean
  canSubmitRebalance: boolean
  canSubmitCover: boolean
  canSubmitQuickTx: boolean

  groupDialogError: string
  deleteGroupDialogError: string
  categoryMetaDialogError: string
  allocationDialogError: string
  deleteCategoryDialogError: string
  rebalanceDialogError: string
  coverDialogError: string
  quickTxDialogError: string

  groupForm: { mode: 'create' | 'edit'; id: string; name: string }
  deleteGroupState: { id: string; name: string }
  categoryMetaForm: {
    mode: 'create' | 'edit'
    id: string
    groupId: string
    name: string
    icon: string
    kind: CategoryKind
    strategyMode: 'allocation' | 'goal'
    allocationCents: number
    allocationInput: string
    goalMode: 'months' | 'monthly_amount'
    goalTargetCents: number
    goalTargetInput: string
    goalMonths: number
    goalMonthlyCents: number
    goalMonthlyInput: string
    propagationMode: PropagationMode
    futureMonthsCount: number
    rolloverAvailable: boolean
  }
  allocationForm: {
    categoryId: string
    categoryName: string
    plannedCents?: number
    amountCents: number
    amountInput: string
    propagationMode: PropagationMode
    futureMonthsCount: number
  }
  deleteCategoryState: { id: string; name: string }
  rebalanceForm: {
    categoryId: string
    categoryName: string
    goalId: string
    shortfallCents: number
    shortfallInput: string
    strategy: RebalanceStrategy
  }
  coverForm: {
    fromCategoryId: string
    toCategoryId: string
    amountCents: number
    amountInput: string
  }
  quickTxForm: {
    accountId: string
    categoryId: string
    date: string
    effectiveDate?: string
    payee: string
    direction: TxDirection
    amountCents: number
    amountInput: string
    status: 'uncleared' | 'cleared' | 'reconciled'
    createTransfer: boolean
    transferAccountId: string
  }
}>()

const emit = defineEmits<{
  'save-allocation': []
  'apply-planned-allocation': []
  'save-group': []
  'delete-group': []
  'save-category-meta': []
  'delete-category': []
  'rebalance': []
  'cover': []
  'quick-tx': []
  'apply-assigned-quick-tx': []
}>()

const allocationDialog = ref<HTMLDialogElement | null>(null)
const groupDialog = ref<HTMLDialogElement | null>(null)
const deleteGroupDialog = ref<HTMLDialogElement | null>(null)
const categoryMetaDialog = ref<HTMLDialogElement | null>(null)
const deleteCategoryDialog = ref<HTMLDialogElement | null>(null)
const rebalanceDialog = ref<HTMLDialogElement | null>(null)
const coverDialog = ref<HTMLDialogElement | null>(null)
const quickTxDialog = ref<HTMLDialogElement | null>(null)

const normalizedCategoryIcon = computed(() => props.categoryMetaForm.icon.trim())

// Automação de Data efetiva no modal de lançamento rápido
const effectiveDateManuallyEdited = ref(false)

const effectiveDateModel = computed({
  get: () => props.quickTxForm.effectiveDate || props.quickTxForm.date,
  set: (val: string) => {
    effectiveDateManuallyEdited.value = true
    props.quickTxForm.effectiveDate = val
  },
})

watch(
  () => props.quickTxForm.date,
  (nextDate) => {
    if (!effectiveDateManuallyEdited.value) {
      props.quickTxForm.effectiveDate = nextDate
    }
  },
)

function bindCurrency(
  raw: string,
  allowNegative: boolean,
  apply: (cents: number, formatted: string) => void,
) {
  const next = digitsToSignedCents(raw, allowNegative)
  apply(next, formatCentsInput(next, allowNegative))
}

function submitCategoryMeta() {
  props.categoryMetaForm.icon = normalizedCategoryIcon.value
  if (!props.canSubmitCategoryMeta) return
  emit('save-category-meta')
}

function openQuickTx() {
  props.quickTxForm.direction = 'outflow'
  effectiveDateManuallyEdited.value = false
  props.quickTxForm.effectiveDate = props.quickTxForm.date
  quickTxDialog.value?.showModal()
}

defineExpose({
  openAllocation: () => allocationDialog.value?.showModal(),
  closeAllocation: () => allocationDialog.value?.close(),
  openGroup: () => groupDialog.value?.showModal(),
  closeGroup: () => groupDialog.value?.close(),
  openDeleteGroup: () => deleteGroupDialog.value?.showModal(),
  closeDeleteGroup: () => deleteGroupDialog.value?.close(),
  openCategoryMeta: () => categoryMetaDialog.value?.showModal(),
  closeCategoryMeta: () => categoryMetaDialog.value?.close(),
  openDeleteCategory: () => deleteCategoryDialog.value?.showModal(),
  closeDeleteCategory: () => deleteCategoryDialog.value?.close(),
  openRebalance: () => rebalanceDialog.value?.showModal(),
  closeRebalance: () => rebalanceDialog.value?.close(),
  openCover: () => coverDialog.value?.showModal(),
  closeCover: () => coverDialog.value?.close(),
  openQuickTx,
  closeQuickTx: () => quickTxDialog.value?.close(),
})
</script>

<template>
  <!-- Editar Valor Alocado -->
  <dialog ref="allocationDialog" class="orc-dialog" aria-labelledby="dialog-alocacao-titulo">
    <h2 id="dialog-alocacao-titulo">Editar valor alocado — {{ allocationForm.categoryName }}</h2>
    <p v-if="allocationDialogError" class="dialog-error" role="alert">{{ allocationDialogError }}</p>
    <form novalidate @submit.prevent="emit('save-allocation')">
      <p class="field">
        <label for="alloc-amount">Valor alocado neste mês</label>
        <span class="money-field money-field--compact">
          <input
            id="alloc-amount"
            :value="allocationForm.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, true, (c, f) => { allocationForm.amountCents = c; allocationForm.amountInput = f })"
          >
        </span>
      </p>

      <p class="field">
        <label for="alloc-propagation">Propagação</label>
        <select id="alloc-propagation" v-model="allocationForm.propagationMode">
          <option value="none">Apenas este mês</option>
          <option value="forever">Indefinidamente (a partir deste ciclo)</option>
          <option value="count">Quantidade definida de meses</option>
        </select>
      </p>

      <p v-if="allocationForm.propagationMode === 'count'" class="field">
        <label for="alloc-future-months">Quantidade de meses</label>
        <input
          id="alloc-future-months"
          v-model.number="allocationForm.futureMonthsCount"
          type="number"
          min="1"
          max="120"
          step="1"
        >
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="allocationDialog?.close()">Cancelar</button>
        <button type="submit">Salvar</button>
      </menu>
    </form>
  </dialog>

  <!-- Grupo -->
  <dialog ref="groupDialog" class="orc-dialog" aria-labelledby="dialog-grupo-titulo">
    <h2 id="dialog-grupo-titulo">{{ groupForm.mode === 'create' ? 'Novo grupo' : 'Editar grupo' }}</h2>
    <p v-if="groupDialogError" class="dialog-error" role="alert">{{ groupDialogError }}</p>
    <form novalidate @submit.prevent="emit('save-group')">
      <p class="field">
        <label for="group-name">Nome</label>
        <input id="group-name" v-model="groupForm.name" type="text">
      </p>
      <menu class="dialog-actions">
        <button type="button" @click="groupDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitGroup">Salvar</button>
      </menu>
    </form>
  </dialog>

  <!-- Excluir Grupo -->
  <dialog ref="deleteGroupDialog" class="orc-dialog" aria-labelledby="dialog-excluir-grupo-titulo">
    <h2 id="dialog-excluir-grupo-titulo">Excluir grupo</h2>
    <p v-if="deleteGroupDialogError" class="dialog-error" role="alert">{{ deleteGroupDialogError }}</p>
    <p>Confirmar exclusão do grupo <strong>{{ deleteGroupState.name }}</strong>?</p>
    <menu class="dialog-actions">
      <button type="button" @click="deleteGroupDialog?.close()">Cancelar</button>
      <button type="button" class="btn-danger" @click="emit('delete-group')">Confirmar exclusão</button>
    </menu>
  </dialog>

  <!-- Categoria + Alocação / Meta -->
  <dialog ref="categoryMetaDialog" class="orc-dialog" aria-labelledby="dialog-cat-meta-titulo">
    <h2 id="dialog-cat-meta-titulo">
      {{ categoryMetaForm.mode === 'create' ? 'Nova categoria' : 'Editar categoria, alocação e meta' }}
    </h2>
    <p v-if="categoryMetaDialogError" class="dialog-error" role="alert">{{ categoryMetaDialogError }}</p>
    <form novalidate @submit.prevent="submitCategoryMeta">
      <p class="field">
        <label for="cm-group">Grupo</label>
        <select id="cm-group" v-model="categoryMetaForm.groupId">
          <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </p>

      <p class="field">
        <label for="cm-name">Nome</label>
        <input id="cm-name" v-model="categoryMetaForm.name" type="text">
      </p>

      <div class="field">
        <label for="cm-icon">Ícone</label>
        <div class="icon-field-row">
          <input
            id="cm-icon"
            v-model="categoryMetaForm.icon"
            type="text"
            placeholder="Ex.: home, shopping_cart ou 🏠"
            autocomplete="off"
          >
          <span class="icon-preview" aria-label="Prévia do ícone">
            <span
              v-if="normalizedCategoryIcon"
              class="material-symbols-outlined"
              aria-hidden="true"
            >
              {{ normalizedCategoryIcon }}
            </span>
            <span v-else class="icon-preview__placeholder" aria-hidden="true">—</span>
          </span>
        </div>
      </div>

      <p class="field">
        <label for="cm-kind">Tipo de envelope</label>
        <select id="cm-kind" v-model="categoryMetaForm.kind">
          <option value="fixed">Despesa fixa</option>
          <option value="variable">Despesa variável</option>
          <option value="goal">Fundo / meta</option>
        </select>
      </p>

      <p class="field">
        <label class="checkbox-row">
          <input v-model="categoryMetaForm.rolloverAvailable" type="checkbox">
          Carregar saldo excedente para o próximo mês
        </label>
      </p>

      <p class="field">
        <label for="cm-strategy">Estratégia</label>
        <select id="cm-strategy" v-model="categoryMetaForm.strategyMode">
          <option value="allocation">Alocação direta (mês / futuros)</option>
          <option value="goal">Meta com prazo</option>
        </select>
      </p>

      <template v-if="categoryMetaForm.strategyMode === 'allocation'">
        <p class="field">
          <label for="cm-alloc">Valor alocado</label>
          <span class="money-field money-field--compact">
            <input
              id="cm-alloc"
              :value="categoryMetaForm.allocationInput"
              type="text"
              inputmode="numeric"
              placeholder="0,00"
              @input="bindCurrency(($event.target as HTMLInputElement).value, true, (c, f) => { categoryMetaForm.allocationCents = c; categoryMetaForm.allocationInput = f })"
            >
          </span>
        </p>

        <p class="field">
          <label for="cm-propagation">Propagação</label>
          <select id="cm-propagation" v-model="categoryMetaForm.propagationMode">
            <option value="none">Apenas este mês</option>
            <option value="forever">Indefinidamente (a partir deste ciclo)</option>
            <option value="count">Quantidade definida de meses</option>
          </select>
        </p>

        <p v-if="categoryMetaForm.propagationMode === 'count'" class="field">
          <label for="cm-future-months">Quantidade de meses</label>
          <input
            id="cm-future-months"
            v-model.number="categoryMetaForm.futureMonthsCount"
            type="number"
            min="1"
            max="120"
            step="1"
          >
        </p>
      </template>

      <template v-else>
        <p class="field">
          <label for="cm-target">Valor alvo</label>
          <span class="money-field money-field--compact">
            <input
              id="cm-target"
              :value="categoryMetaForm.goalTargetInput"
              type="text"
              inputmode="numeric"
              placeholder="0,00"
              @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { categoryMetaForm.goalTargetCents = c; categoryMetaForm.goalTargetInput = f })"
            >
          </span>
        </p>

        <fieldset class="field">
          <legend>Como calcular o plano</legend>
          <label class="checkbox-row">
            <input v-model="categoryMetaForm.goalMode" type="radio" value="months">
            Por quantidade de meses
          </label>
          <label class="checkbox-row">
            <input v-model="categoryMetaForm.goalMode" type="radio" value="monthly_amount">
            Por valor mensal dedicado
          </label>
        </fieldset>

        <p v-if="categoryMetaForm.goalMode === 'months'" class="field">
          <label for="cm-months">Meses</label>
          <input id="cm-months" v-model.number="categoryMetaForm.goalMonths" type="number" min="1" step="1">
        </p>

        <template v-else>
          <p class="field">
            <label for="cm-monthly">Valor por mês</label>
            <span class="money-field money-field--compact">
              <input
                id="cm-monthly"
                :value="categoryMetaForm.goalMonthlyInput"
                type="text"
                inputmode="numeric"
                placeholder="0,00"
                @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { categoryMetaForm.goalMonthlyCents = c; categoryMetaForm.goalMonthlyInput = f })"
              >
            </span>
          </p>
          <p v-if="effectiveGoalMonths > 0" class="meta-hint">
            Estimativa: <strong>{{ effectiveGoalMonths }}</strong> mês(es) para atingir o alvo.
          </p>
        </template>
      </template>

      <menu class="dialog-actions">
        <button type="button" @click="categoryMetaDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitCategoryMeta">Salvar</button>
      </menu>
    </form>
  </dialog>

  <!-- Excluir Categoria -->
  <dialog ref="deleteCategoryDialog" class="orc-dialog" aria-labelledby="dialog-excluir-cat-titulo">
    <h2 id="dialog-excluir-cat-titulo">Excluir categoria</h2>
    <p v-if="deleteCategoryDialogError" class="dialog-error" role="alert">{{ deleteCategoryDialogError }}</p>
    <p>Confirmar exclusão da categoria <strong>{{ deleteCategoryState.name }}</strong>?</p>
    <menu class="dialog-actions">
      <button type="button" @click="deleteCategoryDialog?.close()">Cancelar</button>
      <button type="button" class="btn-danger" @click="emit('delete-category')">Confirmar exclusão</button>
    </menu>
  </dialog>

  <!-- Rebalancear Déficit -->
  <dialog ref="rebalanceDialog" class="orc-dialog" aria-labelledby="dialog-rebalance-titulo">
    <h2 id="dialog-rebalance-titulo">Rebalancear déficit de meta</h2>
    <p>Categoria: <strong>{{ rebalanceForm.categoryName }}</strong></p>
    <p v-if="rebalanceDialogError" class="dialog-error" role="alert">{{ rebalanceDialogError }}</p>
    <form novalidate @submit.prevent="emit('rebalance')">
      <p class="field">
        <label for="reb-shortfall">Valor faltante</label>
        <span class="money-field money-field--compact">
          <input
            id="reb-shortfall"
            :value="rebalanceForm.shortfallInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { rebalanceForm.shortfallCents = c; rebalanceForm.shortfallInput = f })"
          >
        </span>
      </p>

      <p class="field">
        <label for="reb-strategy">Estratégia</label>
        <select id="reb-strategy" v-model="rebalanceForm.strategy">
          <option value="new_month">Criar novo mês no final</option>
          <option value="next_month">Somar no próximo mês</option>
          <option value="last_month">Somar no último mês</option>
          <option value="distribute">Distribuir nos meses restantes</option>
        </select>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="rebalanceDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitRebalance">Rebalancear</button>
      </menu>
    </form>
  </dialog>

  <!-- Cobrir Déficit -->
  <dialog ref="coverDialog" class="orc-dialog" aria-labelledby="dialog-cobrir-titulo">
    <h2 id="dialog-cobrir-titulo">Cobrir déficit no mesmo mês</h2>
    <p v-if="coverDialogError" class="dialog-error" role="alert">{{ coverDialogError }}</p>
    <form novalidate @submit.prevent="emit('cover')">
      <p class="field">
        <label for="cov-from">Origem (com sobra)</label>
        <select id="cov-from" v-model="coverForm.fromCategoryId">
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
        </select>
      </p>

      <p class="field">
        <label for="cov-to">Destino (em déficit)</label>
        <select id="cov-to" v-model="coverForm.toCategoryId">
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
        </select>
      </p>

      <p class="field">
        <label for="cov-amount">Valor</label>
        <span class="money-field money-field--hero">
          <input
            id="cov-amount"
            :value="coverForm.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { coverForm.amountCents = c; coverForm.amountInput = f })"
          >
        </span>
      </p>

      <menu class="dialog-actions">
        <button type="button" @click="coverDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitCover">Realocar no mês</button>
      </menu>
    </form>
  </dialog>

  <!-- Lançar Movimento (Saída) -->
  <dialog ref="quickTxDialog" class="orc-dialog orc-dialog--wide" aria-labelledby="dialog-quick-tx-titulo">
    <h2 id="dialog-quick-tx-titulo">Lançar movimento</h2>
    <p v-if="quickTxDialogError" class="dialog-error" role="alert">{{ quickTxDialogError }}</p>
    <form class="quick-tx-form" novalidate @submit.prevent="emit('quick-tx')">
      <div class="money-hero-row field--full">
        <label for="qtx-amount" class="sr-only">Valor</label>
        <span class="money-field money-field--hero">
          <input
            id="qtx-amount"
            :value="quickTxForm.amountInput"
            type="text"
            inputmode="numeric"
            placeholder="0,00"
            @input="bindCurrency(($event.target as HTMLInputElement).value, false, (c, f) => { quickTxForm.amountCents = c; quickTxForm.amountInput = f })"
          >
        </span>
        <button
          type="button"
          class="money-helper-btn"
          :disabled="!quickTxForm.categoryId"
          @click="emit('apply-assigned-quick-tx')"
        >
          Usar alocado
        </button>
      </div>

      <p class="field">
        <label for="qtx-account">Conta</label>
        <select id="qtx-account" v-model="quickTxForm.accountId">
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">{{ acc.name }}</option>
        </select>
      </p>

      <p class="field">
        <label for="qtx-category">Categoria</label>
        <select id="qtx-category" v-model="quickTxForm.categoryId">
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
        </select>
      </p>

      <p class="field">
        <label for="qtx-date">Data</label>
        <input id="qtx-date" v-model="quickTxForm.date" type="date">
      </p>

      <p class="field">
        <label for="qtx-effective-date">Data efetiva</label>
        <input id="qtx-effective-date" v-model="effectiveDateModel" type="date">
      </p>

      <p class="field field--full">
        <label for="qtx-payee">Favorecido / descrição</label>
        <input id="qtx-payee" v-model="quickTxForm.payee" type="text">
      </p>

      <p class="field field--full">
        <label for="qtx-status">Status</label>
        <select id="qtx-status" v-model="quickTxForm.status">
          <option value="uncleared">Não conferido</option>
          <option value="cleared">Conferido</option>
          <option value="reconciled">Reconciliado</option>
        </select>
      </p>

      <template v-if="selectedQuickTxCategory?.kind === 'goal' && transferDestinationAccounts.length > 0">
        <p class="field field--full">
          <label class="checkbox-row">
            <input v-model="quickTxForm.createTransfer" type="checkbox">
            Registrar transferência para poupança / reserva
          </label>
        </p>

        <p v-if="quickTxForm.createTransfer" class="field field--full">
          <label for="qtx-transfer-account">Conta de destino</label>
          <select id="qtx-transfer-account" v-model="quickTxForm.transferAccountId">
            <option
              v-for="acc in transferDestinationAccounts"
              :key="acc.id"
              :value="acc.id"
            >
              {{ acc.name }}
            </option>
          </select>
        </p>
      </template>

      <menu class="dialog-actions field--full">
        <button type="button" @click="quickTxDialog?.close()">Cancelar</button>
        <button type="submit" :disabled="!canSubmitQuickTx">Salvar movimento</button>
      </menu>
    </form>
  </dialog>
</template>

<style scoped>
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

.field {
  display: grid;
  gap: 0.35rem;
  margin: 0 0 0.85rem;
}

.quick-tx-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
}

.quick-tx-form .field {
  margin: 0;
}

.field--full {
  grid-column: 1 / -1;
}

.money-hero-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.money-hero-row .money-field {
  flex: 1;
  min-width: 0;
}

.icon-field-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.icon-field-row input {
  flex: 1;
  min-width: 0;
}

.icon-preview {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.35rem;
  height: 2.35rem;
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg, var(--color-surface));
  color: var(--color-text);
}

.icon-preview__placeholder {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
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

.money-field--compact::before {
  font-size: 0.95rem;
}

.money-field--compact input {
  font-size: 1rem;
}

.money-field--hero::before {
  font-size: 2rem;
  font-weight: 400;
}

.money-field--hero input {
  padding-left: 0.5rem;
  font-size: 2rem;
  line-height: 1.5;
  font-weight: 400;
  letter-spacing: -0.02em;
}

.money-helper-btn {
  flex-shrink: 0;
  margin-top: 0;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0.25rem 0 0;
  padding: 0;
  padding-top: 1rem;
}

.dialog-error {
  color: var(--status-red-text);
}

.meta-hint {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
/* 
@media (max-width: 520px) {
  .quick-tx-form {
    grid-template-columns: 1fr;
  }
} */
</style>