package com.acme.cockpit.security;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.NullSecurityContextRepository;

/**
 * The actuator has a chain of its own, because the GUI chain refuses {@code /actuator/**} to every
 * user. Its order 98 comes before the 99 of the GUI chain.
 *
 * <p>The platform asks the health without a login. Every other endpoint needs the one user of
 * operations, with HTTP basic.
 */
@Configuration
public class ActuatorSecurityConfiguration {

    private static final String OPERATIONS_ROLE = "OPERATIONS";

    @Bean
    @Order(98)
    public SecurityFilterChain actuatorHttpSecurity(
            final HttpSecurity http,
            @Value("${actuator.realm-name}") final String realmName,
            @Value("${actuator.username}") final String username,
            @Value("${actuator.password}") final String password) throws Exception {

        final var operations = User.withUsername(username)
                .password("{noop}" + password)
                .roles(OPERATIONS_ROLE)
                .build();

        return http
                .securityMatcher("/actuator/**")
                .userDetailsService(new InMemoryUserDetailsManager(operations))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(pathPattern("/actuator/health"), pathPattern("/actuator/health/**"))
                        .permitAll()
                        .requestMatchers(EndpointRequest.toAnyEndpoint())
                        .hasRole(OPERATIONS_ROLE)
                        // A path below /actuator/ which is no exposed endpoint would otherwise
                        // reach the route to the user interface after the login.
                        .anyRequest()
                        .denyAll())
                .httpBasic(basic -> basic.realmName(realmName))
                .securityContext(context -> context.securityContextRepository(new NullSecurityContextRepository()))
                .csrf(AbstractHttpConfigurer::disable)
                .build();
    }

}
