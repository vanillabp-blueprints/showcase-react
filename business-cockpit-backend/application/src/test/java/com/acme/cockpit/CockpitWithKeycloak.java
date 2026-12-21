package com.acme.cockpit;

import java.net.URI;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;

/**
 * The whole application with the Keycloak of {@code keycloak/realm.json} and a MongoDB, for the
 * tests of the login and the logout. Each test class starts and stops its own.
 */
final class CockpitWithKeycloak {

    /** The same version as the docker-compose.yaml. */
    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    /** The same image and the same realm as the docker-compose.yaml. */
    private static final GenericContainer<?> KEYCLOAK = new GenericContainer<>("quay.io/keycloak/keycloak:26.8.3")
            .withCopyFileToContainer(
                    MountableFile.forHostPath(Path.of("..", "keycloak", "realm.json").toAbsolutePath()),
                    "/opt/keycloak/data/import/realm.json")
            .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "admin")
            .withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", "admin")
            .withCommand("start-dev", "--import-realm")
            .withExposedPorts(8080)
            .waitingFor(Wait.forHttp("/realms/business-cockpit").forPort(8080)
                    .withStartupTimeout(Duration.ofMinutes(3)));

    private static ConfigurableApplicationContext cockpit;

    private static int port;

    private CockpitWithKeycloak() {
    }

    static void start() {
        start(List.of());
    }

    /**
     * @param moreArguments arguments a test needs on top, for example the address of a mail server.
     *     An argument with a key of the defaults replaces the default.
     */
    static void start(final List<String> moreArguments) {
        MONGODB.start();
        KEYCLOAK.start();
        final var arguments = new ArrayList<>(Stream.of(
                "--server.port=0",
                "--spring.main.banner-mode=off",
                "--spring.mongodb.uri=" + MONGODB.getReplicaSetUrl("business-cockpit"),
                "--spring.mail.host=localhost",
                "--business-cockpit.application-uri=http://localhost",
                "--business-cockpit.jwt.hmacSHA256-base64=" + Base64.getEncoder().encodeToString(new byte[32]),
                "--business-cockpit.notification.smtp.from=cockpit@localhost",
                // the secrets of keycloak/realm.json, the same as in application-local.yaml
                "--KEYCLOAK_URL=" + keycloak(""),
                "--KEYCLOAK_CLIENT_SECRET=business-cockpit-local",
                "--KEYCLOAK_DIRECTORY_SECRET=business-cockpit-directory-local",
                "--user-interface.uri=http://127.0.0.1:1",
                "--bpms-api.username=workflow-modules",
                "--bpms-api.password={noop}reporting-secret",
                "--actuator.username=operations",
                "--actuator.password=operations-secret")
                // Spring joins two values of one key with a comma, so a key given on top replaces its default.
                .filter(argument -> moreArguments.stream().noneMatch(more -> keyOf(more).equals(keyOf(argument))))
                .toList());
        arguments.addAll(moreArguments);
        cockpit = new SpringApplicationBuilder(CockpitApplication.class).run(arguments.toArray(String[]::new));
        port = ((WebServerApplicationContext) cockpit).getWebServer().getPort();
    }

    private static String keyOf(final String argument) {
        return argument.substring(0, argument.indexOf('='));
    }

    static void stop() {
        if (cockpit != null) {
            cockpit.close();
        }
        KEYCLOAK.stop();
        MONGODB.stop();
    }

    static URI cockpit(final String path) {
        return URI.create("http://localhost:" + port + path);
    }

    static String keycloak(final String path) {
        return "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080) + path;
    }

    static int port() {
        return port;
    }

}
