import { fiatRef } from '@/shared/lib/asset-ref'

/** What the form of «Новый субсчёт» holds: the name, the template and, for a money template, its currency. */
export interface SubAccountDraft {
  name: string
  subType: SubType | ''
  currency: string
}

/**
 * The templates the form offers under a wallet of `kind` (`WalletCatalog`, from `StoreKind::sub_types`): the market
 * accounts of an exchange fill their binding themselves, the money ones are bound to one currency. A token is bound to
 * a coin on one network and a pair to two assets — the crypto sync makes those, so the form leaves them out. Cash is
 * one wallet that holds every currency (owner, 27.11), so it offers no pockets.
 */
export function subAccountTemplates(catalog: WalletCatalog | undefined, kind: StoreKind): SubTypeInfo[] {
  const info = catalog?.kinds.find((entry) => entry.kind === kind)
  if (!info || kind === 'crypto' || kind === 'cash') return []
  return info.sub_types.filter((entry) => entry.shape !== 'pair')
}

/** Whether the template is bound to one currency (a card, a deposit, a pocket). */
export function takesCurrency(template: SubTypeInfo | undefined): boolean {
  return template?.shape === 'asset'
}

/** The `create_store` input of a filled form: the parent's kind, the template, its binding; the rest by default. */
export function subAccountInput(parent: Store, draft: SubAccountDraft, template: SubTypeInfo): CreateStoreInput {
  return {
    name: draft.name.trim(),
    kind: parent.kind,
    color: '',
    note: '',
    parent_id: parent.id,
    sub_type: template.sub_type,
    binding: takesCurrency(template) ? { asset: fiatRef(draft.currency) } : null,
    purpose: null,
    liability: null,
    contact_id: null,
    custody: null,
    property: null,
    secured_by: null,
    provider: null,
    margin: null,
    opening: null,
    card: null,
  }
}
