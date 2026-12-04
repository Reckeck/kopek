import { describe, expect, it } from 'vitest'

import { accountStanding, everyStanding } from './account-standing'

const node = (store: Partial<Store> & { id: string; name: string }, children: StoreTreeNode[] = []) =>
  ({ store, children }) as unknown as StoreTreeNode
const terms = (autoAccrue: boolean) => ({ auto_accrue: autoAccrue }) as DepositTerms
const utility = (id: string, storeId: string | null, extra: Partial<UtilityItem> = {}) =>
  ({
    id,
    name: id,
    active: true,
    kind: { static: { amount: '500' } },
    currency: 'rub',
    property_id: 'flat',
    store_id: storeId,
    category: 'utilities',
    ...extra,
  }) as UtilityItem

const roots = [
  node({ id: 'bank', name: 'Банк' }, [
    node({ id: 'save', name: 'Накопительный', deposit: terms(true) }),
    node({ id: 'term', name: 'Вклад', deposit: terms(false) }),
  ]),
  node({ id: 'cash', name: 'Наличные' }),
  node({ id: 'flat', name: 'Квартира', property: { utilities_pay_day: 10 } as PropertyInfo }),
  node({ id: 'dacha', name: 'Дача' }),
]

describe('accountStanding', () => {
  it('lists the auto interest of a sub-account on the 1st and the bills of a property paid from the account', () => {
    const items = [utility('water', 'bank'), utility('power', 'save')]
    expect(accountStanding(roots, items, 'bank')).toEqual([
      { kind: 'interest', storeId: 'save', via: 'Накопительный', day: 1 },
      { kind: 'utility', propertyId: 'flat', property: 'Квартира', via: null, day: 10 },
    ])
  })

  it('takes a housing item’s due day when the property has no pay day of its own', () => {
    const rent = utility('rent', 'cash', {
      property_id: 'dacha',
      kind: {
        housing: {
          amount: '9000',
          deposit: null,
          due_day: 5,
          automation_id: null,
          contract_from: null,
          contract_to: null,
          remind_days: 30,
          contact_id: null,
        },
      },
    })
    expect(accountStanding(roots, [rent, utility('gas', 'cash', { property_id: 'dacha' })], 'cash')).toEqual([
      { kind: 'utility', propertyId: 'dacha', property: 'Дача', via: null, day: 5 },
    ])
  })

  it('leaves out interest kept by hand, a switched-off item and bills of another account', () => {
    const items = [utility('off', 'bank', { active: false }), utility('other', 'cash'), utility('nobody', null)]
    expect(accountStanding(roots, items, 'bank')).toEqual([
      { kind: 'interest', storeId: 'save', via: 'Накопительный', day: 1 },
    ])
    expect(accountStanding(roots, items, 'term')).toEqual([])
  })

  it('lists every account’s lines, each naming its account, without a filter', () => {
    expect(everyStanding(roots, [utility('water', 'cash')])).toEqual([
      { kind: 'interest', storeId: 'save', via: 'Накопительный', day: 1 },
      { kind: 'utility', propertyId: 'flat', property: 'Квартира', via: 'Наличные', day: 10 },
    ])
  })
})
