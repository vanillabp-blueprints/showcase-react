package com.acme.cockpit.security;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import io.vanillabp.cockpit.bpms.BpmsApiAuthority;
import io.vanillabp.cockpit.bpms.BpmsApiProperties;
import io.vanillabp.cockpit.config.startup.BpmsApiIsConfigured;
import io.vanillabp.cockpit.config.startup.BpmsApiIsNotConfigured;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.www.BasicAuthenticationEntryPoint;
import org.springframework.security.web.context.NullSecurityContextRepository;
import org.springframework.security.web.util.matcher.OrRequestMatcher;

/**
 * The workflow modules report to the BPMS API with HTTP basic, as the one user of
 * {@code bpms-api.username} and {@code bpms-api.password}.
 *
 * <p>The library brings no login. As long as the user is not configured, the conditions leave out
 * the chain, the application still starts, and the startup check of the library says what to add.
 */
@Configuration
public class BpmsApiSecurityConfiguration {

    private final BpmsApiProperties bpmsApiSettings;

    public BpmsApiSecurityConfiguration(final BpmsApiProperties bpmsApiSettings) {
        this.bpmsApiSettings = bpmsApiSettings;
    }

    @Bean
    @Order(1)
    @Conditional(BpmsApiIsConfigured.class)
    public SecurityFilterChain bpmsApiHttpSecurity(final HttpSecurity http) throws Exception {
        final var askForCredentials = new BasicAuthenticationEntryPoint();
        askForCredentials.setRealmName(bpmsApiSettings.getRealmName());
        askForCredentials.afterPropertiesSet();

        return http
                .securityMatcher(new OrRequestMatcher(
                        pathPattern(io.vanillabp.cockpit.bpms.api.v1.BpmsApiController.BPMS_API_URL_PREFIX + "/**"),
                        pathPattern(io.vanillabp.cockpit.bpms.api.v1_1.BpmsApiController.BPMS_API_URL_PREFIX + "/**")))
                .csrf(AbstractHttpConfigurer::disable)
                .cors(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(requests -> requests
                        .anyRequest()
                        .authenticated())
                .authenticationManager(new ProviderManager(
                        new DaoAuthenticationProvider(bpmsApiUserDetailsService())))
                .httpBasic(basic -> basic
                        // A workflow module sends its credentials with every request, so nothing
                        // is kept between two requests.
                        .securityContextRepository(new NullSecurityContextRepository())
                        .authenticationEntryPoint(askForCredentials))
                .build();
    }

    /**
     * The password carries the id of its encoder, for example {@code {noop}secret} on a developer's
     * machine or {@code {bcrypt}$2a$10$...} in production.
     */
    @Bean
    @Conditional(BpmsApiIsConfigured.class)
    public InMemoryUserDetailsManager bpmsApiUserDetailsService() {
        final var workflowModules = User.builder()
                .username(bpmsApiSettings.getUsername())
                .password(bpmsApiSettings.getPassword())
                .roles(BpmsApiAuthority.BPMS_API_ROLE)
                .build();
        return new InMemoryUserDetailsManager(workflowModules);
    }

    /**
     * Without any user store, Spring Boot would invent a user and print its password. Those lines
     * would hide the message of the startup check about the missing BPMS API user.
     */
    @Bean
    @Conditional(BpmsApiIsNotConfigured.class)
    public InMemoryUserDetailsManager noUsersUntilTheBpmsApiIsConfigured() {
        return new InMemoryUserDetailsManager();
    }

}
