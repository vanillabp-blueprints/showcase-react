package com.acme.bank.externalsystems.esignature.api.client;

/**
 * The client of the e-signature, as this module imports it. A type of its own, so an application
 * which imports {@link DefaultApi} into an HTTP service group of its own gets no second bean of
 * this type.
 */
public interface ContractSigningClient extends DefaultApi {
}
