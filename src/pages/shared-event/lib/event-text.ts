import type { SplitKind } from './event-rows'

/** «на всех», «на двоих», «на троих», «на четверых», «на 5», «по штукам»: an i18n key and its count. */
export function splitLabel(kind: SplitKind, among: number): { key: string; count: number } {
  if (kind === 'all') return { key: 'eventScreen.split.all', count: among }
  if (kind === 'units') return { key: 'eventScreen.split.units', count: among }
  if (among >= 2 && among <= 4) return { key: `eventScreen.split.among${among}`, count: among }
  return { key: 'eventScreen.split.among', count: among }
}

/** «за беседку и напитки»: the titles, lower-cased, the last joined by `and`. */
export function forList(titles: string[], and: string): string {
  const words = titles.map((title) => title.toLocaleLowerCase())
  if (words.length < 2) return words.join('')
  return `${words.slice(0, -1).join(', ')} ${and} ${words.at(-1)}`
}
