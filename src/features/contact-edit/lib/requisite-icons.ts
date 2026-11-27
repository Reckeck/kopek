import type { Component } from 'vue'
import { CreditCard, FileText, Landmark, Link, Phone } from 'lucide-vue-next'

/** The round icon of a requisite row (board 848944): a card, a bank account, an address or link, a phone, the rest. */
export const REQUISITE_ICONS: Record<DetailKind, Component> = {
  card: CreditCard,
  iban: Landmark,
  account: Landmark,
  crypto_address: Link,
  url: Link,
  phone: Phone,
  other: FileText,
}
