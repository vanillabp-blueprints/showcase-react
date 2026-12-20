package com.acme.bank.loanmaintenance.api.client;

/**
 * The client of the API of the user interface of 'loan-maintenance', as this module imports it. A
 * type of its own, so an application which imports {@link LoanMaintenanceApi} into an HTTP service
 * group of its own, for example with other keys, gets no second bean of this type.
 */
public interface LoanMaintenanceClient extends LoanMaintenanceApi {
}
