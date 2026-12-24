<script setup lang="ts">
useSeoMeta({
  title: 'Configurações',
})
const { settings, loadSettings, saveSettings } = useOrcCycleSettings()
const { notifyStatus } = useOrcSnackbar()

const rolloverDay = ref(26)
const rebalanceLeadDays = ref(5)

onMounted(() => {
  loadSettings()
  rolloverDay.value = settings.value.monthRolloverDay
  rebalanceLeadDays.value = settings.value.rebalanceLeadDays
})

function handleSave() {
  saveSettings({
    monthRolloverDay: rolloverDay.value,
    rebalanceLeadDays: rebalanceLeadDays.value,
  })
  notifyStatus('Configurações de ciclo salvas.')
}
</script>

<template>
  <main>
    <header>
      <h1>Configurações</h1>
      <nav>
        <NuxtLink to="/">Orçamento</NuxtLink>
        <NuxtLink to="/contas">Contas e transações</NuxtLink>
        <NuxtLink to="/configuracoes">Configurações</NuxtLink>
      </nav>
    </header>

    <section aria-labelledby="ciclo-mes">
      <h2 id="ciclo-mes">Virada do mês e metas</h2>
      <form novalidate @submit.prevent="handleSave">
        <label for="rollover-day">Dia de virada do mês (1–31; ajusta ao último dia se o mês for menor)</label>
        <input id="rollover-day" v-model.number="rolloverDay" type="number" min="1" max="31" step="1">

        <label for="lead-days">Aviso antecipado de rebalanceamento (dias antes da virada)</label>
        <input id="lead-days" v-model.number="rebalanceLeadDays" type="number" min="0" max="31" step="1">

        <menu>
          <button type="submit">Salvar configurações</button>
        </menu>
      </form>
    </section>

    <OrcSnackbar :message="useOrcSnackbar().message.value" :kind="useOrcSnackbar().kind.value" @dismiss="useOrcSnackbar().clear()" />
  </main>
</template>