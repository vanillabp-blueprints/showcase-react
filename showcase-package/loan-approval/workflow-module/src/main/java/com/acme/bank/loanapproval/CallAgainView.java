package com.acme.bank.loanapproval;

import java.time.OffsetDateTime;

/**
 * What a call which did not reach the customer led to.
 *
 * @param attempts   How often the advisor called without reaching the customer, this call included.
 * @param followUpDate When the task comes back into the list of open tasks.
 */
public record CallAgainView(
    int attempts,
    OffsetDateTime followUpDate) {
}
