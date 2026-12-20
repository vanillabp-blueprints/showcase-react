package com.acme.cockpit.userinterface;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.cloud.gateway.server.mvc.filter.BeforeFilterFunctions;
import org.springframework.cloud.gateway.server.mvc.handler.GatewayRouterFunctions;
import org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.web.servlet.function.RequestPredicates;
import org.springframework.web.servlet.function.support.RouterFunctionMapping;

/**
 * Passes every path the backend does not answer itself to the user interface: to its nginx image,
 * or to the dev server of the user interface with the profile {@code ui-dev-server}. Only the
 * address in {@code user-interface.uri} differs.
 *
 * <p>The route sits behind the security chains like every other path. The client of the gateway,
 * which the library brings, speaks HTTP/1.1, so the Vite dev server understands it.
 */
@Configuration
@ConditionalOnProperty("user-interface.uri")
public class UserInterfaceRouteConfiguration {

    /**
     * After the controllers (order 0) and after the routes of the workflow modules below /wm/
     * (order -1), so the GUI API, the login and the modules answer first.
     */
    private static final int AFTER_THE_CONTROLLERS = Ordered.LOWEST_PRECEDENCE - 10;

    /**
     * A mapping of its own, and no bean of the type RouterFunction: Spring MVC puts every such bean
     * into its one mapping, which it asks before the controllers, and a route for every path there
     * would take every GET of the GUI API.
     */
    @Bean
    public RouterFunctionMapping userInterfaceRoute(@Value("${user-interface.uri}") final String userInterface) {
        final var everyPathTheBackendDoesNotKnow = GatewayRouterFunctions
                .route("user-interface")
                .route(RequestPredicates.method(HttpMethod.GET).and(RequestPredicates.path("/**")),
                        HandlerFunctions.http())
                .before(BeforeFilterFunctions.uri(userInterface))
                .build();
        final var mapping = new RouterFunctionMapping(everyPathTheBackendDoesNotKnow);
        mapping.setOrder(AFTER_THE_CONTROLLERS);
        return mapping;
    }

}
