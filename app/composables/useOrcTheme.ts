export type OrcThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'orc-theme-mode-v1'

export function useOrcTheme() {
  const theme = useState<OrcThemeMode>('orc-theme-mode', () => 'light')
  const isDark = computed(() => theme.value === 'dark')

  function applyThemeToDom(mode: OrcThemeMode) {
    if (!import.meta.client) return
    const root = document.documentElement
    root.dataset.theme = mode
    root.classList.toggle('dark', mode === 'dark')
    root.style.colorScheme = mode
  }

  function loadTheme() {
    if (!import.meta.client) return
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === 'dark' || saved === 'light') {
        theme.value = saved
      } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        theme.value = 'dark'
      }
    } catch {
      // mantém o valor atual em memória
    }
    applyThemeToDom(theme.value)
  }

  function setTheme(mode: OrcThemeMode) {
    theme.value = mode
    if (import.meta.client) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode)
      } catch {
        // ignora falha de storage em modo restrito
      }
    }
    applyThemeToDom(mode)
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return {
    theme,
    isDark,
    loadTheme,
    setTheme,
    toggleTheme,
  }
}