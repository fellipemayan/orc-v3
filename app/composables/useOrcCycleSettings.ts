export interface OrcCycleSettings {
  monthRolloverDay: number
  rebalanceLeadDays: number
}

const STORAGE_KEY = 'orc-cycle-settings-v1'

function clampDayToMonth(year: number, month1To12: number, day: number): number {
  const lastDay = new Date(year, month1To12, 0).getDate()
  return Math.min(Math.max(1, Math.trunc(day)), lastDay)
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function useOrcCycleSettings() {
  const settings = useState<OrcCycleSettings>('orc-cycle-settings', () => ({
    monthRolloverDay: 26,
    rebalanceLeadDays: 5,
  }))

  function loadSettings() {
    if (!import.meta.client) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<OrcCycleSettings>
      settings.value = {
        monthRolloverDay: Math.max(1, Math.min(31, Math.trunc(Number(parsed.monthRolloverDay ?? 26)))),
        rebalanceLeadDays: Math.max(0, Math.min(31, Math.trunc(Number(parsed.rebalanceLeadDays ?? 5)))),
      }
    } catch {
      // mantém padrão
    }
  }

  function saveSettings(next: OrcCycleSettings) {
    const clean: OrcCycleSettings = {
      monthRolloverDay: Math.max(1, Math.min(31, Math.trunc(next.monthRolloverDay))),
      rebalanceLeadDays: Math.max(0, Math.min(31, Math.trunc(next.rebalanceLeadDays))),
    }
    settings.value = clean
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean))
    }
  }

  function cycleKeyToMonthIso(year: number, month1To12: number): string {
    const m = String(month1To12).padStart(2, '0')
    return `${year}-${m}-01`
  }

  function getCurrentCycleKey(referenceDate = new Date()): { year: number; month: number; monthIso: string } {
    const year = referenceDate.getFullYear()
    const month1To12 = referenceDate.getMonth() + 1
    const day = referenceDate.getDate()

    if (day >= settings.value.monthRolloverDay) {
      const next = new Date(year, month1To12, 1)
      return {
        year: next.getFullYear(),
        month: next.getMonth() + 1,
        monthIso: cycleKeyToMonthIso(next.getFullYear(), next.getMonth() + 1),
      }
    }

    return {
      year,
      month: month1To12,
      monthIso: cycleKeyToMonthIso(year, month1To12),
    }
  }

  function isFutureCycle(year: number, month1To12: number, referenceDate = new Date()): boolean {
    const current = getCurrentCycleKey(referenceDate)
    return cycleKeyToMonthIso(year, month1To12) > current.monthIso
  }

  function getCycleBounds(year: number, month1To12: number) {
    const rollover = settings.value.monthRolloverDay
    const startDay = clampDayToMonth(year, month1To12, rollover)
    const startDate = new Date(year, month1To12 - 1, startDay)

    const nextMonth = month1To12 === 12 ? 1 : month1To12 + 1
    const nextYear = month1To12 === 12 ? year + 1 : year
    const endDay = clampDayToMonth(nextYear, nextMonth, rollover)
    const nextRolloverDate = new Date(nextYear, nextMonth - 1, endDay)

    return { startDate, nextRolloverDate }
  }

  function getCycleEndIso(year: number, month1To12: number): string {
    const lastDay = new Date(year, month1To12, 0)
    return toIsoDate(lastDay)
  }

  function daysUntilRollover(year: number, month: number) {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    const rolloverDay = clampDayToMonth(year, month, settings.value.monthRolloverDay)
    const rolloverDate = new Date(year, month - 1, rolloverDay)

    const diffMs = rolloverDate.getTime() - today.getTime()
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
  }

  function shiftMonthIso(monthIso: string, deltaMonths: number): string {
    const now = new Date()
    const parts = monthIso.split('-').map(Number)
    const y = parts[0] || now.getFullYear()
    const m = parts[1] || now.getMonth() + 1
    const date = new Date(y, m - 1 + deltaMonths, 1)
    return cycleKeyToMonthIso(date.getFullYear(), date.getMonth() + 1)
  }

  return {
    settings,
    loadSettings,
    saveSettings,
    cycleKeyToMonthIso,
    getCurrentCycleKey,
    isFutureCycle,
    getCycleBounds,
    getCycleEndIso,
    daysUntilRollover,
    shiftMonthIso,
  }
}