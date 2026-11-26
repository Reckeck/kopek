/**
 * The line under an account's name in the list: its kind and how many sub-accounts it has. A kind
 * that only repeats the name («Наличные» under «Наличные») is left out — the board's row has no line then.
 */
export function accountSubtitle(name: string, kind: string, subAccounts: string | null): string {
  const ownKind = kind.trim().toLowerCase() === name.trim().toLowerCase() ? '' : kind
  return [ownKind, subAccounts].filter(Boolean).join(' · ')
}
