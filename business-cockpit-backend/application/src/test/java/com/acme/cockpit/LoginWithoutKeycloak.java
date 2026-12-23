package com.acme.cockpit;

import java.util.stream.Stream;

/**
 * The keys of the login for a test which starts the application without a Keycloak.
 *
 * <p>{@code application.yaml} names Keycloak by its issuer, and Spring reads the discovery document
 * of the issuer while the application starts. So without a Keycloak the start would fail. These keys
 * give the registration of the login a provider with fixed endpoints instead. Nobody answers there:
 * such a test only looks where the login sends a browser.
 */
final class LoginWithoutKeycloak {

    private static final String PROVIDER = "keycloak-without-discovery";

    /** Where the login sends a browser which is not logged in yet. */
    static final String AUTHORIZATION_URI = "http://localhost:1/realms/business-cockpit/protocol/openid-connect/auth";

    private LoginWithoutKeycloak() {
    }

    /**
     * The arguments of the command line of a test, with the keys of the login and of the user
     * directory added. The user directory asks Keycloak too, but only when it needs a user.
     */
    static String[] addedTo(final String... arguments) {
        final var providerKeys = "--spring.security.oauth2.client.provider." + PROVIDER;
        final var keysWithoutKeycloak = Stream.of(
                "--spring.security.oauth2.client.registration.keycloak.provider=" + PROVIDER,
                "--spring.security.oauth2.client.registration.keycloak.client-secret=unused",
                providerKeys + ".authorization-uri=" + AUTHORIZATION_URI,
                providerKeys + ".token-uri=http://localhost:1/realms/business-cockpit/protocol/openid-connect/token",
                providerKeys + ".jwk-set-uri=http://localhost:1/realms/business-cockpit/protocol/openid-connect/certs",
                providerKeys + ".user-name-attribute=preferred_username",
                "--business-cockpit.user-directory.keycloak.server-url=http://localhost:1",
                "--business-cockpit.user-directory.keycloak.client-secret=unused");
        return Stream.concat(Stream.of(arguments), keysWithoutKeycloak).toArray(String[]::new);
    }

}
