<script setup lang="ts">
useSeoMeta({
  title: 'Entrar',
})

definePageMeta({
  layout: 'auth',
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const config = useRuntimeConfig()

const email = ref('')
const password = ref('')
const mode = ref<'password' | 'magic_link'>('password')
const message = ref('')
const errorMessage = ref('')
const loading = ref(false)

watchEffect(() => {
  if (user.value) {
    navigateTo('/')
  }
})

function resolveEmailRedirectTo() {
  const configured = String(config.public?.siteUrl ?? '').trim().replace(/\/+$/, '')
  if (configured) return `${configured}/confirm`
  return `${window.location.origin}/confirm`
}

async function handleSubmit() {
  errorMessage.value = ''
  message.value = ''
  loading.value = true

  try {
    if (mode.value === 'password') {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value,
      })
      if (error) throw error
      await navigateTo('/')
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.value.trim(),
        options: {
          emailRedirectTo: resolveEmailRedirectTo(),
        },
      })
      if (error) throw error
      message.value = 'Link de acesso enviado para o e-mail.'
    }
  } catch (err: any) {
    errorMessage.value = err?.message ?? 'Falha ao autenticar.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth-card" aria-labelledby="auth-title">
    <header class="auth-header">
      <p class="auth-eyebrow">ORC</p>
      <h1 id="auth-title">Entrar</h1>
      <p class="auth-subtitle">Acesse seu orçamento com senha ou link mágico.</p>
    </header>

    <section aria-labelledby="form-login">
      <h2 id="form-login" class="sr-only">Autenticação</h2>

      <form class="auth-form" @submit.prevent="handleSubmit">
        <fieldset class="mode-fieldset">
          <legend>Método de entrada</legend>
          <div class="mode-options">
            <label class="mode-option" :class="{ 'is-active': mode === 'password' }">
              <input v-model="mode" type="radio" value="password">
              <span>E-mail e senha</span>
            </label>
            <label class="mode-option" :class="{ 'is-active': mode === 'magic_link' }">
              <input v-model="mode" type="radio" value="magic_link">
              <span>Link mágico</span>
            </label>
          </div>
        </fieldset>

        <div class="field">
          <label for="login-email">E-mail</label>
          <input
            id="login-email"
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="voce@exemplo.com"
            required
          >
        </div>

        <div v-if="mode === 'password'" class="field">
          <label for="login-password">Senha</label>
          <input
            id="login-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
          >
        </div>

        <button type="submit" class="btn-primary submit-btn" :disabled="loading">
          {{ loading ? 'Entrando...' : mode === 'password' ? 'Entrar' : 'Enviar link de acesso' }}
        </button>
      </form>

      <p v-if="message" class="feedback is-success" role="status">{{ message }}</p>
      <p v-if="errorMessage" class="feedback is-error" role="alert">{{ errorMessage }}</p>
    </section>
  </main>
</template>

<style scoped>
.auth-card {
  width: 100%;
  max-width: 26rem;
  padding: clamp(1.25rem, 4vw, 2rem);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background-color: var(--color-surface) !important;
  color: var(--color-text);
  box-shadow: var(--shadow-dialog);
}

.auth-header {
  display: grid;
  gap: 0.25rem;
  margin-bottom: 1.25rem;
}

.auth-eyebrow {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}

.auth-header h1 {
  font-size: 1.5rem;
  line-height: 1.2;
}

.auth-subtitle {
  font-size: 0.9rem;
  color: var(--color-text-muted);
}

.auth-form {
  display: grid;
  gap: 1rem;
}

.mode-fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

.mode-fieldset legend {
  margin-bottom: 0.45rem;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--color-text-muted);
}

.mode-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem;
}

.mode-option {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-bg);
  color: var(--color-text);
  font-size: 0.85rem;
  cursor: pointer;
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.mode-option input {
  margin: 0;
}

.mode-option:hover {
  background-color: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}

.mode-option.is-active {
  border-color: var(--color-primary);
  background-color: var(--color-primary);
  color: var(--color-text-inverse);
  font-weight: 600;
}

.field {
  display: grid;
  gap: 0.35rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--color-text-muted);
}

.field input {
  width: 100%;
  min-width: 0;
  background-color: var(--color-bg);
  color: var(--color-text);
}

.submit-btn {
  width: 100%;
  padding: 0.7rem 1rem;
}

.feedback {
  margin-top: 0.9rem;
  padding: 0.65rem 0.75rem;
  border-radius: var(--radius-md);
  font-size: 0.875rem;
}

.feedback.is-success {
  background-color: var(--status-green-bg);
  color: var(--status-green-text);
}

.feedback.is-error {
  background-color: var(--status-red-bg);
  color: var(--status-red-text);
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

@media (max-width: 480px) {
  .mode-options {
    grid-template-columns: 1fr;
  }
}
</style>