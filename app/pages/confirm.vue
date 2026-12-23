<script setup lang="ts">
const user = useSupabaseUser()

watch(
  user,
  async (currentUser) => {
    if (currentUser) {
      await navigateTo('/')
    }
  },
  { immediate: true },
)
</script>

<template>
  <main>
    <header>
      <h1>Confirmando sessão</h1>
    </header>
    <p role="status">Validando seu acesso ao ORC...</p>
  </main>
</template>