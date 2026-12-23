package com.acme.cockpit;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.LoggerFactory;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.event.ApplicationPreparedEvent;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.testcontainers.mongodb.MongoDBContainer;

/**
 * The whole application starts against a MongoDB replica set, with only the keys a deployment sets
 * from its environment variables, and answers the platform's questions about its health.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class CockpitApplicationIT {

    private static final String BPMS_API_USER = "workflow-modules";

    private static final String BPMS_API_PASSWORD = "reporting-secret";

    private static final String OPERATIONS_USER = "operations";

    private static final String OPERATIONS_PASSWORD = "operations-secret";

    /** The same major version as the docker-compose.yaml. */
    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private static ConfigurableApplicationContext cockpit;

    private static int port;

    private static String startupLog;

    @BeforeAll
    static void startTheCockpit() {
        MONGODB.start();
        final var recordedLog = new ListAppender<ILoggingEvent>();
        recordedLog.start();
        final var libraryLogger = (Logger) LoggerFactory.getLogger("io.vanillabp.cockpit");
        cockpit = new SpringApplicationBuilder(CockpitApplication.class)
                // Spring Boot sets up the logging again while it prepares the environment. So the
                // recorder joins after that, and still before the first bean.
                .listeners(event -> {
                    if (event instanceof ApplicationPreparedEvent) {
                        libraryLogger.addAppender(recordedLog);
                    }
                })
                .run(LoginWithoutKeycloak.addedTo(
                        "--server.port=0",
                        "--spring.main.banner-mode=off",
                        "--spring.mongodb.uri=" + MONGODB.getReplicaSetUrl("business-cockpit"),
                        "--spring.mail.host=localhost",
                        "--business-cockpit.application-uri=http://localhost",
                        "--business-cockpit.jwt.hmacSHA256-base64=" + Base64.getEncoder().encodeToString(new byte[32]),
                        "--business-cockpit.notification.smtp.from=cockpit@localhost",
                        "--user-interface.uri=http://127.0.0.1:1",
                        "--bpms-api.username=" + BPMS_API_USER,
                        "--bpms-api.password={noop}" + BPMS_API_PASSWORD,
                        "--actuator.username=" + OPERATIONS_USER,
                        "--actuator.password=" + OPERATIONS_PASSWORD));
        port = ((WebServerApplicationContext) cockpit).getWebServer().getPort();
        libraryLogger.detachAppender(recordedLog);
        startupLog = recordedLog.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .collect(Collectors.joining("\n"));
    }

    @AfterAll
    static void stopTheCockpit() {
        if (cockpit != null) {
            cockpit.close();
        }
        MONGODB.stop();
    }

    @Test
    void BE_037_the_platform_asks_the_health_without_a_login() {
        final var health = get("/actuator/health", null);

        assertThat(health.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(health.body()).contains("\"status\":\"UP\"").doesNotContain("components");
    }

    @Test
    void BE_037_liveness_and_readiness_answer_without_a_login() {
        assertThat(get("/actuator/health/liveness", null).statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(get("/actuator/health/readiness", null).statusCode()).isEqualTo(HttpStatus.OK.value());
    }

    @Test
    void BE_037_a_path_below_the_actuator_which_is_no_endpoint_is_refused_also_to_operations() {
        final var noEndpoint = get("/actuator/env", basicLogin(OPERATIONS_USER, OPERATIONS_PASSWORD));

        assertThat(noEndpoint.statusCode()).isEqualTo(HttpStatus.FORBIDDEN.value());
    }

    @Test
    void BE_006_the_bpms_api_refuses_a_module_with_a_wrong_password() {
        final var report = send(HttpRequest.newBuilder(url("/bpms/api/v1_1/workflow-module/any-module"))
                .header("Authorization", basicLogin(BPMS_API_USER, "wrong"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{ \"id\": \"any-module\" }"))
                .build());

        assertThat(report.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(report.headers().firstValue("WWW-Authenticate").orElseThrow()).startsWith("Basic realm=\"BPMS-API\"");
    }

    @Test
    void BE_006_the_start_log_names_no_missing_security_chain() {
        assertThat(startupLog)
                .contains("switched @EnableWebSecurity on for the whole application")
                .doesNotContain("no security chain named");
    }

    @Test
    void BE_014_the_gui_api_is_closed_to_a_caller_without_a_login() {
        assertThat(get("/gui/api/v1/workflow-module", null).statusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_017_the_information_about_the_application_names_its_title_without_a_login() {
        final var information = get("/gui/api/v1/app/info", null);

        assertThat(information.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(information.body()).contains("ACME Business Cockpit");
    }

    @Test
    void BE_017_a_list_answers_401_without_a_login() {
        assertThat(get("/gui/api/v1/tasklist/user-tasks", null).statusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_017_a_page_without_a_login_is_sent_on_to_the_provider() {
        final var page = send(HttpRequest.newBuilder(url("/tasks/4711")).header("Accept", "text/html").GET().build());
        assertThat(page.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var startOfTheLogin = url("/").resolve(page.headers().firstValue("Location").orElseThrow());
        assertThat(startOfTheLogin.getPath()).isEqualTo("/oauth2/authorization/keycloak");

        final var toTheProvider = send(HttpRequest.newBuilder(startOfTheLogin).header("Accept", "text/html").GET().build());
        assertThat(toTheProvider.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        assertThat(toTheProvider.headers().firstValue("Location").orElseThrow())
                .startsWith(LoginWithoutKeycloak.AUTHORIZATION_URI + "?");
    }

    @Test
    void BE_004_every_list_of_the_user_interface_is_answered_and_no_other_list_path() {
        final var answeredRequests = answeredRequestsOfTheLibrary();

        assertThat(answeredRequests).as("the lists the user interface offers").contains(
                "POST /gui/api/v1/usertask",
                "POST /gui/api/v1/usertask/count",
                "POST /gui/api/v1/current-user/usertask",
                "POST /gui/api/v1/current-user/usertask/count",
                "POST /gui/api/v1/workflow",
                "POST /gui/api/v1/workflow/count",
                "GET /gui/api/v1/workflow-module");
        assertThat(answeredRequests).as("the interview offers no list of the roles")
                .noneMatch(request -> request.contains("/user-roles/"));
        assertThat(answeredRequests).as("the case list and the modules have one base path only")
                .noneMatch(request -> request.startsWith("POST /gui/api/v1/current-user/workflow"))
                .noneMatch(request -> request.startsWith("GET /gui/api/v1/current-user/workflow-module"));
    }

    /** Every method and path the controllers below {@code /gui/api/v1} answer, as "POST /path". */
    private static Set<String> answeredRequestsOfTheLibrary() {
        final var mappings = cockpit.getBean("requestMappingHandlerMapping", RequestMappingHandlerMapping.class);
        return mappings.getHandlerMethods().keySet().stream()
                .flatMap(mapping -> mapping.getMethodsCondition().getMethods().stream()
                        .flatMap(method -> mapping.getPatternValues().stream()
                                .map(path -> method.name() + " " + path)))
                .filter(request -> request.contains(" /gui/api/v1/"))
                .collect(Collectors.toSet());
    }

    private static URI url(final String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private static String basicLogin(final String user, final String password) {
        return "Basic " + Base64.getEncoder()
                .encodeToString((user + ":" + password).getBytes(StandardCharsets.UTF_8));
    }

    private static HttpResponse<String> get(final String path, final String authorization) {
        final var request = HttpRequest.newBuilder(url(path)).GET();
        if (authorization != null) {
            request.header("Authorization", authorization);
        }
        return send(request.build());
    }

    private static HttpResponse<String> send(final HttpRequest request) {
        try {
            return HTTP.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException failed) {
            throw new IllegalStateException("The request to " + request.uri() + " failed", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The request to " + request.uri() + " was interrupted", interrupted);
        }
    }

}
