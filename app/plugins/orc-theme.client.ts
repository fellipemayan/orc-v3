export default defineNuxtPlugin(() => {
  const { loadTheme } = useOrcTheme()
  loadTheme()
})