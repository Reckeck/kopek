/** «Напечатайте УДАЛИТЬ» (board 1041047): the typed word, case and outer spaces aside, is the asked one. */
export function typedWordMatches(typed: string, word: string): boolean {
  return typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase()
}
