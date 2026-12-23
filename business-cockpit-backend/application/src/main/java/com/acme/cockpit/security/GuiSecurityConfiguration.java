package com.acme.cockpit.security;

import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.appInfoRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.assetsRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.currentUserRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.staticRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.updatesRequestMatcher;
import static io.vanillabp.cockpit.config.web.WebSecurityConfiguration.workflowModulesProxyRequestMatcher;
import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import io.vanillabp.cockpit.config.properties.ApplicationProperties;
import io.vanillabp.cockpit.support.security.jwt.JwtAuthenticationToken;
import io.vanillabp.cockpit.support.security.jwt.JwtMapper;
import io.vanillabp.cockpit.support.security.jwt.JwtRenewalFilter;
import io.vanillabp.cockpit.support.security.jwt.JwtSecurityContextRepository;
import io.vanillabp.cockpit.support.security.jwt.PassiveJwtSecurityFilter;
import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.ObjectPostProcessor;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.oauth2.client.web.OAuth2LoginAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * How a person logs in to the cockpit: at the Keycloak of {@code spring.security.oauth2.client.*}.
 * After the login every request carries the cookie of the cockpit, and nothing else counts as a
 * login. The backend reads no {@code Authorization} header.
 *
 * <p>The chain takes every request which no chain before it takes. The user interface runs behind
 * the backend, so a page without a login goes to Keycloak before any file of the user interface
 * loads.
 */
@Configuration
public class GuiSecurityConfiguration {

    /**
     * The paths a program asks for and no person opens in the browser. Without a login they answer
     * 401 and not the redirect to Keycloak: a {@code fetch} or an {@code import()} of the user
     * interface would follow the redirect and fail there.
     */
    private static final RequestMatcher ASKED_FOR_BY_A_PROGRAM = new OrRequestMatcher(
            pathPattern("/gui/api/**"),
            workflowModulesProxyRequestMatcher);

    @Bean
    @Order(99)
    public SecurityFilterChain guiHttpSecurity(
            final HttpSecurity http,
            final ApplicationProperties properties,
            final JwtSecurityContextRepository theCookieOfTheLogin,
            final JwtMapper<? extends JwtAuthenticationToken> jwtMapper,
            final ClientRegistrationRepository clientRegistrations) throws Exception {

        // PKCE ties the code to the browser which asked for it. Spring Security adds it on its own
        // only for a client without a secret, and this client has one.
        final var authorizationRequests = new DefaultOAuth2AuthorizationRequestResolver(
                clientRegistrations,
                OAuth2AuthorizationRequestRedirectFilter.DEFAULT_AUTHORIZATION_REQUEST_BASE_URI);
        authorizationRequests.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());

        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(AbstractHttpConfigurer::disable)
                // Without the anonymous login, a request without a login has no authentication at all.
                // So the library answers 401 to the question for the current user as well.
                .anonymous(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(requests -> requests
                        // A request dispatched again, for the update stream or when the browser
                        // went away, passed this chain on its first dispatch. The cookie is read
                        // once per request, so a second check would find no login and log an error.
                        // When Tomcat finds the connection gone first, it includes the error page into
                        // the answer that has started already, and that dispatch is an INCLUDE.
                        .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR, DispatcherType.INCLUDE)
                        .permitAll()
                        // The library asks for these before anybody is logged in. The user settings
                        // below /gui/api/v1/app/current-user/ stay closed.
                        .requestMatchers(appInfoRequestMatcher, currentUserRequestMatcher, assetsRequestMatcher,
                                staticRequestMatcher)
                        .permitAll()
                        // The actuator chain takes the endpoints of operations first. Whatever it
                        // leaves is no business of a user of the cockpit.
                        .requestMatchers(pathPattern("/actuator/**"))
                        .denyAll()
                        .anyRequest()
                        .authenticated())
                // Written before oauth2Login adds its redirect to Keycloak, so it is asked first.
                .exceptionHandling(exceptions -> exceptions
                        .defaultAuthenticationEntryPointFor(
                                new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                                ASKED_FOR_BY_A_PROGRAM))
                .oauth2Login(login -> login
                        .authorizationEndpoint(endpoint -> endpoint
                                .authorizationRequestResolver(authorizationRequests))
                        // keeps the ID token for the logout at Keycloak
                        .successHandler(new ProviderLogoutHandler.KeepTheIdToken())
                        .withObjectPostProcessor(writeTheLoginInto(theCookieOfTheLogin)))
                .logout(logout -> logout
                        .logoutUrl(ProviderLogoutHandler.LOGOUT_PATH)
                        .logoutSuccessHandler(new ProviderLogoutHandler(properties.getJwt(), clientRegistrations)))
                // Behind the filters which log in: the request which ends the login has no cookie
                // yet, and every later request has nothing but the cookie.
                .addFilterAfter(new PassiveJwtSecurityFilter(properties.getJwt(), jwtMapper),
                        BasicAuthenticationFilter.class)
                // Renews the cookie while somebody works. It reads the login the filter before
                // has restored, so it comes right behind it.
                .addFilterAfter(new JwtRenewalFilter(properties.getJwt(), jwtMapper, updatesRequestMatcher),
                        PassiveJwtSecurityFilter.class)
                .build();
    }

    /**
     * Makes the login at Keycloak end in the cookie of the cockpit.
     *
     * <p>{@code oauth2Login(login -> login.securityContextRepository(..))} looks like the place for
     * this, but Spring Security replaces that repository with the HTTP session while it builds the
     * chain. The login would then seem to work, without the cookie. A post processor runs after
     * that replacement.
     */
    private static ObjectPostProcessor<OAuth2LoginAuthenticationFilter> writeTheLoginInto(
            final JwtSecurityContextRepository theCookieOfTheLogin) {
        return new ObjectPostProcessor<>() {
            @Override
            public <O extends OAuth2LoginAuthenticationFilter> O postProcess(final O filter) {
                filter.setSecurityContextRepository(theCookieOfTheLogin);
                return filter;
            }
        };
    }

}
