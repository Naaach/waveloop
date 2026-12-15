/** 75.4321 → "1:15.432" (decimals = 3 por defecto). */
export function formatTime(t: number, decimals = 3): string {
  if (!Number.isFinite(t) || t < 0) t = 0
  const factor = 10 ** decimals
  const total = Math.round(t * factor) / factor
  const m = Math.floor(total / 60)
  const s = total - m * 60
  const whole = Math.floor(s + 1e-9)
  let str = `${m}:${String(whole).padStart(2, '0')}`
  if (decimals > 0) {
    const frac = Math.round((s - whole) * factor)
    str += '.' + String(Math.min(frac, factor - 1)).padStart(decimals, '0')
  }
  return str
}

/** "1:15.432", "75.4", "1:15" → segundos (o null si no se entiende). */
export function parseTime(str: string): number | null {
  const s = str.trim().replace(',', '.')
  if (!s) return null
  const parts = s.split(':')
  if (parts.length > 2) return null
  const nums = parts.map(Number)
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null
  return parts.length === 2 ? nums[0] * 60 + nums[1] : nums[0]
}

export function formatDuration(t: number): string {
  return formatTime(t, 0)
}
