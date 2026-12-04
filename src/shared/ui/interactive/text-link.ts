import { interactiveVariants } from './interactive.variants'

/** A link in a sentence or a heading: the text turns ink on hover. */
export const TEXT_LINK = interactiveVariants({ kind: 'text' })

/** A link in a sentence or a heading that is underlined on hover and keeps its colour. */
export const TEXT_LINK_UNDERLINE = interactiveVariants({ kind: 'text', underline: true })
