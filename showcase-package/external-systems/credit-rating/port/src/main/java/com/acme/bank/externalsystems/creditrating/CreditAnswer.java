package com.acme.bank.externalsystems.creditrating;

import java.time.OffsetDateTime;

/**
 * The answer of the credit agency to an inquiry.
 *
 * @param agencyReference The reference the agency gave the inquiry.
 * @param reference       The bank's own reference of the inquiry.
 * @param score           The credit score from 0 to 1000. Higher is better.
 * @param reportedAt      When the agency made the report.
 */
public record CreditAnswer(
    String agencyReference,
    String reference,
    int score,
    OffsetDateTime reportedAt) {
}
