/**
 * The demo's chains, so the chain card can be seen in the browser: a plain one (two linked operations, a net per asset)
 * and an exchange one (₽ → USDT, funded by a move between own wallets, with one unrelated operation that stays under
 * «Связано»). Also one operation in two subcategories: its row and card read «Продукты › Вода, Хлеб».
 */
export function demoChains(
  common: (hours: number, comment: string, categories?: string[]) => TxCommonInput,
  stores: { cash: string; bank: string; exchange: string },
  rub: AssetIdent,
  usdt: AssetIdent,
): TransactionInput[] {
  const details: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }
  const linked = (hours: number, comment: string, flow: string, categories: string[] = []) => ({
    ...common(hours, comment, categories),
    flow_id: flow,
  })
  const plain = 'mock-flow-cash-out'
  const swap = 'mock-flow-rub-usdt'
  return [
    {
      type: 'transfer',
      common: linked(60, 'Снял наличные', plain),
      from: { store: stores.bank },
      to: { store: stores.cash },
      asset: rub,
      amount: '10000',
      fee: null,
      network: null,
      tx_hash: null,
      debt: null,
    },
    {
      type: 'payment',
      common: linked(58, 'Рынок', plain, ['groceries']),
      store_id: stores.cash,
      asset: rub,
      amount: '3200',
      fee: null,
      to: { raw: 'Рынок' },
      details,
    },
    {
      type: 'transfer',
      common: linked(36, 'Пополнить для обмена', swap),
      from: { store: stores.bank },
      to: { store: stores.cash },
      asset: rub,
      amount: '60000',
      fee: null,
      network: null,
      tx_hash: null,
      debt: null,
    },
    {
      type: 'convert',
      common: linked(34, 'Обмен ₽ на USDT', swap),
      from: { account: { store: stores.cash }, asset: rub, amount: '60000' },
      to: { account: { store: stores.exchange }, asset: usdt, amount: '640' },
      fee: null,
      rate_override: null,
    },
    {
      type: 'payment',
      common: linked(33, 'Такси до обменника', swap, ['taxi']),
      store_id: stores.cash,
      asset: rub,
      amount: '350',
      fee: null,
      to: { raw: 'Яндекс Go' },
      details,
    },
    {
      type: 'payment',
      common: common(30, 'Вода и хлеб', ['water', 'bread']),
      store_id: stores.bank,
      asset: rub,
      amount: '420',
      fee: null,
      to: { raw: 'Магнит' },
      details,
    },
  ]
}
