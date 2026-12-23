<script setup lang="ts">
import { formatCentsToBrl } from '~/utils/currency'
import type { TxStatus } from '~/composables/useOrcAccountsLedger'

defineProps<{
  transactions: Array<Record<string, any>>
  updatingStatusIds: Record<string, boolean>
}>()

const emit = defineEmits<{
  'status-change': [tx: Record<string, any>, nextStatus: TxStatus]
  edit: [tx: Record<string, any>]
  delete: [tx: Record<string, any>]
}>()

function getTxCents(tx: Record<string, any>): number {
  const cents =
    tx.amount !== undefined && tx.amount !== null
      ? Number(tx.amount)
      : Math.round(Number(tx.amount_decimal ?? 0) * 100)
  return Number.isFinite(cents) ? cents : 0
}
</script>

<template>
  <div class="table-wrap">
    <table class="ledger-table">
      <thead>
        <tr>
          <th scope="col">Data</th>
          <th scope="col">Conta</th>
          <th scope="col">Categoria</th>
          <th scope="col">Favorecido</th>
          <th scope="col" class="num-col">Valor</th>
          <th scope="col">Status</th>
          <th scope="col">Transferência</th>
          <th scope="col" class="actions-col">Ações</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="transactions.length === 0">
          <td colspan="8" class="empty-row">
            Nenhum lançamento encontrado.
          </td>
        </tr>

        <tr v-for="tx in transactions" :key="tx.transaction_id ?? tx.id">
          <td class="tabular-nums">{{ tx.date }}</td>
          <td>{{ tx.account_name }}</td>
          <td>{{ tx.category_name ?? '—' }}</td>
          <td>{{ tx.payee ?? '—' }}</td>
          <td
            class="num-col tabular-nums"
            :class="{
              'is-negative': getTxCents(tx) < 0,
              'is-positive': getTxCents(tx) > 0,
            }"
          >
            {{ formatCentsToBrl(getTxCents(tx)) }}
          </td>
          <td>
            <select
              :aria-label="`Status de ${tx.payee || tx.account_name || tx.date}`"
              :value="tx.status"
              :disabled="Boolean(updatingStatusIds[String(tx.transaction_id ?? tx.id ?? '')])"
              @change="emit('status-change', tx, ($event.target as HTMLSelectElement).value as TxStatus)"
            >
              <option value="uncleared">Não conferido</option>
              <option value="cleared">Conferido</option>
              <option value="reconciled">Reconciliado</option>
            </select>
          </td>
          <td>{{ tx.is_transfer ? 'Sim' : 'Não' }}</td>
          <td class="actions-col">
            <div class="row-actions">
              <button type="button" @click="emit('edit', tx)">Editar</button>
              <button type="button" class="btn-danger" @click="emit('delete', tx)">Excluir</button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.ledger-table {
  width: 100%;
  border-collapse: collapse;
}

.ledger-table th,
.ledger-table td {
  padding: 0.7rem 0.9rem;
  border-bottom: 1px solid color-mix(in oklch, var(--color-border) 70%, transparent);
  text-align: left;
  vertical-align: middle;
}

.ledger-table tbody tr:last-child td {
  border-bottom: 0;
}

.ledger-table th {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
}

.num-col {
  text-align: right;
  white-space: nowrap;
}

.actions-col {
  text-align: right;
  white-space: nowrap;
}

.row-actions {
  display: inline-flex;
  gap: 0.4rem;
}

.is-negative {
  color: var(--status-red-text);
  font-weight: 600;
}

.is-positive {
  color: var(--status-green-text);
  font-weight: 600;
}

.btn-danger {
  color: var(--status-red-text);
}

.empty-row {
  text-align: center;
  color: var(--color-text-muted);
}
</style>