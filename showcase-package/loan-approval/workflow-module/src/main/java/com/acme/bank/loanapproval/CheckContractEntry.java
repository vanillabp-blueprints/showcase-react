package com.acme.bank.loanapproval;

/**
 * What the clerk entered in the form of "Check contract". A checkbox which was not sent counts as
 * not set.
 *
 * @param signatureMatches The signature matches the identity document.
 * @param allPagesSigned   All pages of the contract are signed.
 */
public record CheckContractEntry(
    boolean signatureMatches,
    boolean allPagesSigned) {
}
