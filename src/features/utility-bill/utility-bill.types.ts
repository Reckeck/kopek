export interface UtilityBillDialogProps {
  propertyId: string
  /** `YYYY-MM`: the month the bill is for (the one before the month it is paid in). */
  period: string
}

/** One line of the bill sheet: the line and whether it is paid now. */
export interface BillRow {
  line: UtilityBillLine
  include: boolean
}
