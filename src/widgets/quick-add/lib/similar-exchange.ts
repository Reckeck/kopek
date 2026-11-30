/**
 * Q124 (owner, 30.11): «Как так произошло, что создались 2 операции?» — an exchange entered twice for one deal: a
 * «Повторить» (it keeps the date and every field, owner 29.11) or a «Сохранить и ещё» saved as new while the owner meant
 * the first one. Before the save the form says «Похожая операция уже есть · Открыть» when an exchange of that day gave
 * from the same wallet and got the same sum in the same currency, whatever wallet got it.
 */
export interface ExchangeDraft {
  storeId: string
  /** What the exchange got, as the form holds it. */
  toAmount: string
  toSymbol: string
  /** The operation being edited: never its own look-alike. */
  exceptId: string | null
}

const sum = (raw: string) => Number(raw.replace(/\s/g, '').replace(',', '.'))

/** The day's stored exchange the draft looks like (the list holds that day's exchanges only), or `null`. */
export function similarExchange(draft: ExchangeDraft, sameDay: Transaction[]): Transaction | null {
  const got = sum(draft.toAmount)
  if (!draft.storeId || !draft.toSymbol || !Number.isFinite(got) || got <= 0) return null
  const symbol = draft.toSymbol.toLowerCase()
  return (
    sameDay.find((tx) => {
      if (!('convert' in tx) || tx.convert.meta.id === draft.exceptId) return false
      const { from, to } = tx.convert
      return (
        'store' in from.account &&
        from.account.store === draft.storeId &&
        to.asset.symbol.toLowerCase() === symbol &&
        sum(to.amount) === got
      )
    }) ?? null
  )
}
