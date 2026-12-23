export function digitsToSignedCents(raw: string, allowNegative = false): number {
  const trimmed = raw.trim()
  const isNegative = allowNegative && trimmed.startsWith('-')
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return 0
  const cents = Number.parseInt(digits, 10)
  if (!Number.isFinite(cents)) return 0
  return isNegative ? -cents : cents
}

export function formatCentsInput(cents: number, allowNegative = false): string {
  if (!Number.isFinite(cents) || cents === 0) return '0,00'
  const sign = cents < 0 && allowNegative ? '-' : ''
  const abs = Math.abs(Math.trunc(cents))
  const intPart = Math.floor(abs / 100).toLocaleString('pt-BR')
  const decPart = String(abs % 100).padStart(2, '0')
  return `${sign}${intPart},${decPart}`
}

export function formatCentsToBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}