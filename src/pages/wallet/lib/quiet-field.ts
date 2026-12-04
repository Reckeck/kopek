// check-ui-ignore interactive-states: a text field on focus (border turns ink, no ring): a field, not something that opens
/**
 * A field of the account sheets on focus: the border turns to ink, no ring around it (owner, 27.11: the thick
 * double ring of a focused field was too loud; the picker search went quiet the same day).
 */
export const QUIET_FIELD =
  'focus-visible:border-foreground focus-visible:ring-0 focus-visible:ring-offset-0 aria-invalid:focus-visible:border-destructive'
