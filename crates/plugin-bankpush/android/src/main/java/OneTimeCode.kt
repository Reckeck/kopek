package io.kopek.bankpush

/**
 * What the listener tells apart by itself; everything else is the core's. A one-time code is dropped before it is
 * written anywhere: the same check as `secret.rs`, whose test compares the words.
 */
internal object OneTimeCode {
  private const val WORDS = "код(?:а|ом|у)?|пароль|code|password|passcode|otp|cvc|cvv|пин|pin"
  // Spelt out instead of \b and \W, which are not the same in every regex engine for Cyrillic.
  private const val LETTER = "[\\p{L}\\p{N}_]"
  private const val BREAK = "[^\\p{L}\\p{N}_]"
  private const val WORD = "(?<!$LETTER)(?:$WORDS)(?!$LETTER)"
  private const val DIGITS = "(?<!$LETTER)(?:\\d{4,8}|\\d{3}[\\s-]\\d{3})(?!$LETTER)"
  private const val GAP = "$BREAK+(?:\\p{L}+$BREAK+){0,4}"
  private val code = Regex("$WORD$GAP$DIGITS|$DIGITS$GAP$WORD", RegexOption.IGNORE_CASE)

  private const val CURRENCY = "(?:₽|руб|р\\.|RUB|RUR|USD|EUR|[$€])"
  private val sum = Regex("\\d\\s?$CURRENCY|$CURRENCY\\s?\\d", RegexOption.IGNORE_CASE)

  fun isIn(text: String): Boolean = code.containsMatchIn(text)

  /** Only a text with a sum is worth a notice: an advert or a greeting is not an operation. */
  fun namesSum(text: String): Boolean = sum.containsMatchIn(text)
}
