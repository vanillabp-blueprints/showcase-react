package com.acme.cockpit;

import static com.acme.cockpit.CockpitWithKeycloak.cockpit;
import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.simulator.BpmsApiReporter;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/**
 * A notification e-mail reaches Mailpit, with a link in the paths of {@code Q-ROUTES}. Jane logs in
 * and opens the cockpit, which makes her a recipient, and asks for mails about all cases. A simulated workflow module then
 * names her as a candidate of a new user task, and the cockpit sends her a mail.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class NotificationMailIT {

    /** The same image as the docker-compose.yaml. */
    private static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.35.1")
            .withEnv("MP_SMTP_AUTH_ACCEPT_ANY", "1")
            .withEnv("MP_SMTP_AUTH_ALLOW_INSECURE", "1")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forHttp("/api/v1/messages").forPort(8025));

    /** The cockpit looks for new user tasks every second in this test, and sends the mail a moment later. */
    private static final Duration TIME_TO_SEND_THE_MAIL = Duration.ofSeconds(30);

    private static final HttpClient MAILPIT_CLIENT = HttpClient.newHttpClient();

    @BeforeAll
    static void startTheCockpitWithAMailServer() {
        MAILPIT.start();
        CockpitWithKeycloak.start(List.of(
                "--spring.mail.host=" + MAILPIT.getHost(),
                "--spring.mail.port=" + MAILPIT.getMappedPort(1025),
                // a test waits for a mail, so the cockpit looks every second and not every minute
                "--business-cockpit.notification.interval=PT1S"));
    }

    @AfterAll
    static void stopEverything() {
        CockpitWithKeycloak.stop();
        MAILPIT.stop();
    }

    @Test
    void BE_016_a_notification_mail_reaches_mailpit_with_the_paths_of_the_user_interface() {
        final var jane = new Browser();
        jane.logIn("jane", "jane");
        // The cockpit notifies only users who used it recently. It notes the use when the user
        // interface asks who is logged in, so the test asks the same.
        assertThat(jane.get(cockpit("/gui/api/v1/app/current-user"), "application/json").statusCode())
                .isEqualTo(HttpStatus.OK.value());
        final var settings = jane.send(HttpRequest.newBuilder(cockpit("/gui/api/v1/notifications/config"))
                .header(HttpHeaders.CONTENT_TYPE, "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString("{ \"globalAllViaMedium\": { \"email\": true } }"))
                .build());
        assertThat(settings.statusCode()).isEqualTo(HttpStatus.OK.value());

        final var module = new BpmsApiReporter(cockpit("/"), "workflow-modules", "reporting-secret");
        module.registerTheModuleFor("LOAN_OFFICERS");
        final var userTaskId = module.reportUserTask("\"candidateUsers\": [\"jane\"]");

        final var mail = waitForTheMailTo("jane@doe.com");
        // Jane has no language of her own, so the mail is English, the default of the cockpit.
        assertThat(mail).contains("http://localhost/tasks/" + userTaskId)
                .doesNotContain("/task/" + userTaskId);
    }

    /** Answers the text of the first mail to the address, as soon as Mailpit has it. */
    private static String waitForTheMailTo(final String address) {
        final var giveUpAt = Instant.now().plus(TIME_TO_SEND_THE_MAIL);
        final var idOfAMessage = Pattern.compile("\"ID\":\"([^\"]+)\"");
        while (true) {
            final var found = mailpit("/api/v1/search?query=" + URLEncoder.encode("to:" + address, StandardCharsets.UTF_8));
            final var id = idOfAMessage.matcher(found);
            if (id.find()) {
                return mailpit("/api/v1/message/" + id.group(1));
            }
            assertThat(Instant.now()).as("a mail to " + address + " has reached Mailpit").isBefore(giveUpAt);
            pause();
        }
    }

    private static String mailpit(final String path) {
        final var address = URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
        final var answer = Browser.send(MAILPIT_CLIENT, HttpRequest.newBuilder(address).GET().build());
        assertThat(answer.statusCode()).as(path).isEqualTo(HttpStatus.OK.value());
        return answer.body();
    }

    private static void pause() {
        try {
            Thread.sleep(500);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The wait for the mail was interrupted", interrupted);
        }
    }

}
