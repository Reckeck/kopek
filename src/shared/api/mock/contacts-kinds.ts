/**
 * Browser mock of a person's and an exchanger's own fields (owner 27.11): like
 * `kopek_household::contact_kinds`, a draft without the section keeps what is stored.
 */

export function mockPlanPerson(
  stored: Contact | null,
  kind: ContactKind,
  draft: PersonProfile | undefined,
): PersonProfile | undefined {
  if (!draft || kind !== 'person') return stored?.person
  const birthday = draft.birthday?.trim() || undefined
  if (birthday && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) {
    throw { code: 'INVALID_INPUT', message: 'birthday: not a YYYY-MM-DD date' }
  }
  return { birthday }
}

export function mockPlanExchanger(
  stored: Contact | null,
  kind: ContactKind,
  draft: ExchangerProfile | undefined,
): ExchangerProfile | undefined {
  if (!draft || kind !== 'exchanger') return stored?.exchanger
  return { platform: draft.platform.trim(), p2p: draft.p2p }
}
