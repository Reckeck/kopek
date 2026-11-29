import { currencySymbol } from '@/shared/lib/format'

/** What the currency button reads: the symbol when the currency has one («₽», «฿»), else the code («CHF», «USDT»). */
export function currencyLabel(code: string): string {
  if (!code) return ''
  const symbol = currencySymbol(code)
  return symbol.toUpperCase() === code.toUpperCase() ? code.toUpperCase() : symbol
}
