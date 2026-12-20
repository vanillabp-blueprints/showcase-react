package com.acme.bank.audit;

/**
 * A value which differs from the state before.
 *
 * @param field The name of the value, the same in every state and every language.
 * @param from  The value before, {@code null} if there was none.
 * @param to    The value afterwards, {@code null} if it was taken away.
 */
public record FieldChange(
    String field,
    Value from,
    Value to) {
}
