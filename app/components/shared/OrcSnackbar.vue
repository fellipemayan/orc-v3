<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    message: string
    kind?: 'status' | 'alert'
    durationMs?: number
    actionKey?: number
    undoLabel?: string
    undoDisabled?: boolean
  }>(),
  {
    kind: 'status',
    durationMs: 5500,
    actionKey: 0,
    undoLabel: '',
    undoDisabled: false,
  },
)

const emit = defineEmits<{
  dismiss: []
  undo: []
}>()

let timer: ReturnType<typeof setTimeout> | null = null

function clearTimer() {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

watch(
  () => [props.message, props.actionKey, props.durationMs] as const,
  ([nextMessage, , duration]) => {
    clearTimer()
    if (nextMessage && duration > 0) {
      timer = setTimeout(() => {
        emit('dismiss')
      }, duration)
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  clearTimer()
})
</script>

<template>
  <aside
    v-if="message"
    class="orc-snackbar"
    :class="`orc-snackbar--${kind}`"
    :role="kind === 'alert' ? 'alert' : 'status'"
    aria-live="polite"
  >
    <p class="orc-snackbar__message">{{ message }}</p>

    <div class="orc-snackbar__actions">
      <button
        v-if="undoLabel"
        type="button"
        class="orc-snackbar__undo"
        :disabled="undoDisabled"
        @click="emit('undo')"
      >
        {{ undoDisabled ? 'Desfazendo...' : undoLabel }}
      </button>

      <button
        type="button"
        class="orc-snackbar__close"
        aria-label="Fechar mensagem"
        @click="emit('dismiss')"
      >
        ×
      </button>
    </div>
  </aside>
</template>

<style scoped>
.orc-snackbar {
  position: fixed;
  left: 16px;
  bottom: 16px;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  max-width: min(30rem, calc(100vw - 2rem));
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.orc-snackbar--alert {
  border-color: var(--status-red-text);
}

.orc-snackbar__message {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

.orc-snackbar__actions {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
}

.orc-snackbar__undo {
  padding: 0.32rem 0.6rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: color-mix(in oklch, var(--color-surface) 82%, var(--color-text) 18%);
  color: var(--color-text);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}

.orc-snackbar__undo:hover:not(:disabled) {
  background: color-mix(in oklch, var(--color-surface) 72%, var(--color-text) 28%);
}

.orc-snackbar__undo:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.orc-snackbar__close {
  padding: 0.2rem 0.45rem;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  font-size: 1.05rem;
  line-height: 1;
  cursor: pointer;
}

.orc-snackbar__close:hover {
  color: var(--color-text);
  background: color-mix(in oklch, var(--color-surface) 86%, var(--color-text) 14%);
}
</style>