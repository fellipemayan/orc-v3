<script setup lang="ts">
const props = defineProps<{
  year: number
  month: number
  currentYear: number
  currentMonth: number
}>()

const emit = defineEmits<{
  select: [payload: { year: number; month: number }]
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const draftYear = ref(props.year)
const draftMonth = ref(props.month)

const MONTHS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
]

function open() {
  draftYear.value = props.year
  draftMonth.value = props.month
  dialogRef.value?.showModal()
}

function close() {
  dialogRef.value?.close()
}

function confirmSelection() {
  emit('select', { year: draftYear.value, month: draftMonth.value })
  close()
}

function jumpToCurrent() {
  draftYear.value = props.currentYear
  draftMonth.value = props.currentMonth
  emit('select', { year: draftYear.value, month: draftMonth.value })
  close()
}

defineExpose({ open, close })
</script>

<template>
  <dialog ref="dialogRef" class="cycle-modal" aria-labelledby="cycle-modal-title">
    <header class="cycle-modal-header">
      <h2 id="cycle-modal-title">Selecionar ciclo</h2>
      <div class="year-stepper">
        <button type="button" aria-label="Ano anterior" @click="draftYear -= 1">‹</button>
        <strong class="year-label tabular-nums">{{ draftYear }}</strong>
        <button type="button" aria-label="Próximo ano" @click="draftYear += 1">›</button>
      </div>
    </header>

    <div class="month-grid" role="group" aria-label="Meses">
      <button
        v-for="(label, idx) in MONTHS"
        :key="label"
        type="button"
        class="month-btn"
        :class="{ 'is-selected': draftMonth === idx + 1 }"
        @click="draftMonth = idx + 1"
      >
        {{ label }}
      </button>
    </div>

    <menu class="cycle-modal-actions">
      <button type="button" @click="jumpToCurrent">Mês atual</button>
      <div class="right-actions">
        <button type="button" @click="close">Cancelar</button>
        <button type="button" @click="confirmSelection">Aplicar</button>
      </div>
    </menu>
  </dialog>
</template>

<style scoped>
.cycle-modal {
  width: min(23rem, calc(100vw - 2rem));
  padding: 1.15rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.cycle-modal::backdrop {
  background: oklch(0% 0 0 / 0.55);
}

.cycle-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
}

.year-stepper {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.year-label {
  min-width: 3.5rem;
  text-align: center;
}

.month-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.45rem;
}

.month-btn {
  padding: 0.65rem 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
}

.month-btn.is-selected {
  border-color: var(--color-text);
  font-weight: 700;
  background: color-mix(in oklch, var(--color-surface) 80%, var(--color-text) 20%);
}

.cycle-modal-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 1rem 0 0;
  padding: 0;
}

.right-actions {
  display: flex;
  gap: 0.5rem;
}
</style>