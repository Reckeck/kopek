export interface MatchPart {
  text: string
  hit: boolean
}

/** Splits `text` at every case-insensitive occurrence of `needle`, so the picker can mark what the search matched. */
export function matchParts(text: string, needle: string): MatchPart[] {
  const wanted = needle.trim().toLocaleLowerCase()
  if (!wanted) return [{ text, hit: false }]
  const folded = text.toLocaleLowerCase()
  // A fold that changes the length (rare scripts) would shift the offsets: show the text plain.
  if (folded.length !== text.length) return [{ text, hit: false }]
  const parts: MatchPart[] = []
  let from = 0
  for (let at = folded.indexOf(wanted); at >= 0; at = folded.indexOf(wanted, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false })
    parts.push({ text: text.slice(at, at + wanted.length), hit: true })
    from = at + wanted.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false })
  return parts
}
