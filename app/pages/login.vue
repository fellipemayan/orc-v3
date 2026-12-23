<script setup lang="ts">
const supabase = useSupabaseClient()
const user = useSupabaseUser()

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

async function handleSubmit() {
  errorMessage.value = ''
  message.value = ''
  loading.value = true

  try {
    if (mode.value === 'password') {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.value,
        password: password.value,
      })
      if (error) throw error
      await navigateTo('/')
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.value,
        options: {
          emailRedirectTo: `${window.location.origin}/confirm`,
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
  <main>
    <header>
      <h1>Entrar no ORC</h1>
    </header>

    <section aria-labelledby="form-login">
      <h2 id="form-login">Autenticação</h2>

      <form @submit.prevent="handleSubmit">
        <fieldset>
          <legend>Método de entrada</legend>
          <label>
            <input v-model="mode" type="radio" value="password">
            E-mail e senha
          </label>
          <label>
            <input v-model="mode" type="radio" value="magic_link">
            Link mágico por e-mail
          </label>
        </fieldset>

        <label for="login-email">E-mail</label>
        <input id="login-email" v-model="email" type="email" autocomplete="email" required>

        <template v-if="mode === 'password'">
          <label for="login-password">Senha</label>
          <input id="login-password" v-model="password" type="password" autocomplete="current-password" required>
        </template>

        <button type="submit" :disabled="loading">
          {{ loading ? 'Entrando...' : 'Entrar' }}
        </button>
      </form>

      <p v-if="message" role="status">{{ message }}</p>
      <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
    </section>
  </main>
</template>