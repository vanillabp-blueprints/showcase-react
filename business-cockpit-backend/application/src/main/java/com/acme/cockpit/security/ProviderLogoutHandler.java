package com.acme.cockpit.security;

import io.vanillabp.cockpit.support.security.jwt.JwtProperties;
import io.vanillabp.cockpit.support.security.jwt.JwtSecurityContextRepository;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.authentication.SavedRequestAwareAuthenticationSuccessHandler;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.WebUtils;

/**
 * Ends the login in the cockpit and the session at Keycloak as well. Keycloak keeps a session of its
 * own. Without its end, the next page after the logout goes to Keycloak, Keycloak sees its session
 * and sends the user back logged in, without a question. The logout would then do nothing that a
 * reload does not undo.
 *
 * <p>So the browser goes on to the {@code end_session_endpoint} of Keycloak, with the ID token of
 * the login as {@code id_token_hint}, so Keycloak asks no question, and with the start page as
 * {@code post_logout_redirect_uri}. The realm allows that address, and the start page then asks
 * for a new login.
 *
 * <p>The cockpit keeps nothing of Keycloak after the login, so {@link KeepTheIdToken} keeps the ID
 * token in a cookie of its own. Spring Security's {@code OidcClientInitiatedLogoutSuccessHandler}
 * does not help: it takes the ID token from the login of the request, and that login is the
 * cockpit's own token.
 */
class ProviderLogoutHandler implements LogoutSuccessHandler {

    /** The id of the registration in {@code spring.security.oauth2.client.registration}. */
    static final String REGISTRATION_ID = "keycloak";

    static final String ID_TOKEN_COOKIE = "bc-id-token";

    /** The browser sends the cookie of the ID token with the logout only. */
    static final String LOGOUT_PATH = "/logout";

    private final JwtProperties loginCookieSettings;

    private final ClientRegistrationRepository clientRegistrations;

    ProviderLogoutHandler(final JwtProperties loginCookieSettings, final ClientRegistrationRepository clientRegistrations) {
        this.loginCookieSettings = loginCookieSettings;
        this.clientRegistrations = clientRegistrations;
    }

    @Override
    public void onLogoutSuccess(
            final HttpServletRequest request,
            final HttpServletResponse response,
            final Authentication authentication) throws IOException {
        JwtSecurityContextRepository.clearCookie(loginCookieSettings, response);
        final var idToken = Optional.ofNullable(WebUtils.getCookie(request, ID_TOKEN_COOKIE)).map(Cookie::getValue);
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(ID_TOKEN_COOKIE, "")
                .path(LOGOUT_PATH)
                .maxAge(0)
                .build()
                .toString());

        final var startPage = ServletUriComponentsBuilder.fromContextPath(request).path("/").toUriString();
        final var keycloak = clientRegistrations.findByRegistrationId(REGISTRATION_ID);
        // Spring reads the end of a session from the discovery document of the issuer. A provider
        // configured by single endpoints has none, and the logout ends the cockpit's login only.
        final var endOfTheSession = keycloak.getProviderDetails().getConfigurationMetadata().get("end_session_endpoint");
        if (endOfTheSession == null) {
            response.sendRedirect(startPage);
            return;
        }
        response.sendRedirect(UriComponentsBuilder.fromUriString(endOfTheSession.toString())
                // Without the hint, for a login from before this handler, Keycloak asks the user.
                .queryParamIfPresent("id_token_hint", idToken)
                .queryParam("client_id", keycloak.getClientId())
                .queryParam("post_logout_redirect_uri", startPage)
                .encode()
                .toUriString());
    }

    /**
     * Keeps the ID token of Keycloak after the login, for the logout. The cookie is {@code HttpOnly},
     * so no script reads it.
     */
    static class KeepTheIdToken extends SavedRequestAwareAuthenticationSuccessHandler {

        @Override
        public void onAuthenticationSuccess(
                final HttpServletRequest request,
                final HttpServletResponse response,
                final Authentication authentication) throws ServletException, IOException {
            if (authentication.getPrincipal() instanceof OidcUser user) {
                response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(ID_TOKEN_COOKIE, user.getIdToken().getTokenValue())
                        .httpOnly(true)
                        .secure(request.isSecure())
                        .sameSite("Lax")
                        .path(LOGOUT_PATH)
                        .build()
                        .toString());
            }
            super.onAuthenticationSuccess(request, response, authentication);
        }

    }

}
