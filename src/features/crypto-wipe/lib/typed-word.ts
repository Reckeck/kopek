/** The typed word, case and outer spaces aside, is the asked one (as the vault delete). */
export function typedWordMatches(typed: string, word: string): boolean {
  return typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase()
}
