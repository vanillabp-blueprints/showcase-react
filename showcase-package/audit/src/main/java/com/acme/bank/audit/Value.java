package com.acme.bank.audit;

/**
 * A value of a case as a reader sees it, in both languages of the bank.
 *
 * @param en The value in English.
 * @param de The value in German.
 */
public record Value(
    String en,
    String de) {

  /**
   * A value which reads the same in both languages, such as a name, a number or a date.
   *
   * @param text The value, or {@code null} for nothing.
   * @return The value, or {@code null} if there is none.
   */
  public static Value same(
      final Object text) {

    return (text == null)
        ? null
        : new Value(text.toString(), text.toString());

  }

}
