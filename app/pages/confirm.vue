<script setup lang="ts">
useSeoMeta({
  title: 'Entrar',
})

definePageMeta({
  layout: 'auth',
})

const route = useRoute()
const supabase = useSupabaseClient()
const user = useSupabaseUser()

const errorMessage = ref('')
const checking = ref(true)

watch(
  user,
  async (currentUser) => {
    if (currentUser) {
      await navigateTo('/')
    }
  },
  { immediate: true },
)

onMounted(async () => {
  const queryError =
    String(route.query.error_description ?? route.query.error ?? '').trim()

  if (queryError) {
    errorMessage.value = decodeURIComponent(queryError)
    checking.value = false
    return
  }

  const code = typeof route.query.code === 'string' ? route.query.code : ''
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      errorMessage.value = error.message || 'Não foi possível validar o link de confirmação.'
      checking.value = false
      return
    }
  }

  const { data, error } = await supabase.auth.getSession()
  if (error) {
    errorMessage.value = error.message || 'Falha ao ler a sessão.'
    checking.value = false
    return
  }

  if (data.session?.user) {
    await navigateTo('/')
    return
  }

  window.setTimeout(() => {
    if (!user.value && !errorMessage.value) {
      checking.value = false
      errorMessage.value = 'Sessão não confirmada. Solicite um novo link de acesso.'
    }
  }, 4000)
})
</script>

<template>
  <main class="confirm-card" aria-labelledby="confirm-title">
    <header class="confirm-header">
      <p class="confirm-eyebrow">ORC</p>
      <h1 id="confirm-title">Confirmando sessão</h1>
    </header>

    <p v-if="checking && !errorMessage" class="confirm-status" role="status">
      Validando seu acesso ao ORC...
    </p>

    <div v-else class="confirm-error" role="alert">
      <p>{{ errorMessage || 'Não foi possível confirmar sua sessão.' }}</p>
      <NuxtLink to="/login" class="btn-primary confirm-link">Voltar para o login</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.confirm-card {
  width: 100%;
  max-width: 24rem;
  padding: clamp(1.25rem, 4vw, 2rem);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg, var(--radius-md));
  background: var(--color-surface);
  text-align: center;
  box-shadow: 0 12px 32px color-mix(in oklch, var(--color-text) 8%, transparent);
}

.confirm-eyebrow {
  margin: 0 0 0.25rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}

.confirm-header h1 {
  margin: 0 0 0.75rem;
  font-size: 1.35rem;
}

.confirm-status {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.92rem;
}

.confirm-error {
  display: grid;
  gap: 0.9rem;
  color: var(--status-red-text);
  font-size: 0.9rem;
}

.confirm-link {
  display: inline-flex;
  justify-content: center;
  text-decoration: none;
  padding: 0.65rem 1rem;
}
</style>