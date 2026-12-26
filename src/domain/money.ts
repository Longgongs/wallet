import type { Satang } from './types.ts'

/** Reads the digits directly, so no binary fraction is ever rounded. */
export function toSatang(baht: number | string): Satang {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(baht).trim())
  if (!match) throw new Error(`Invalid amount: "${baht}"`)

  const [, sign, whole, fraction = ''] = match
  const satang = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return sign && satang !== 0 ? -satang : satang
}

const bahtFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatSatang(satang: Satang): string {
  return bahtFormat.format(satang === 0 ? 0 : satang / 100)
}
