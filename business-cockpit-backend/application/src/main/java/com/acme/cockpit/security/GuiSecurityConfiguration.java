package com.acme.cockpit.security;

import static org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.pathPattern;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;

/**
 * The chain of the GUI API and of every other path that no chain before it takes.
 *
 * <p>The cockpit has no login yet, so this chain refuses every request with 401, except the files
 * of the user interface below /assets/. They carry no data and load without a login. It must exist all
 * the same: once the application has any chain, Spring Boot's default chain is gone, and a request
 * which no chain takes would not be checked at all. The login replaces this chain.
 */
@Configuration
public class GuiSecurityConfiguration {

    @Bean
    @Order(99)
    public SecurityFilterChain guiHttpSecurity(final HttpSecurity http) throws Exception {
        return http
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(pathPattern(HttpMethod.GET, "/assets/**"))
                        .permitAll()
                        .anyRequest()
                        .denyAll())
                .exceptionHandling(refusal -> refusal
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .csrf(AbstractHttpConfigurer::disable)
                .build();
    }
}
