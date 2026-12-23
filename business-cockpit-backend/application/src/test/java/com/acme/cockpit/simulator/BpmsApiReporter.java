package com.acme.cockpit.simulator;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Stands in for a workflow module: it registers the module and reports user tasks and cases through
 * the BPMS API of the cockpit over HTTP, as a module does in production. A test sets up its data only
 * this way, never in the database.
 */
public final class BpmsApiReporter {

    /** The module every report names. */
    public static final String WORKFLOW_MODULE = "loan-approval";

    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private final URI bpmsApi;

    private final String authorization;

    /**
     * @param cockpit the address of the cockpit, for example {@code http://localhost:8080}
     * @param user the user of the BPMS API
     * @param password the password of that user
     */
    public BpmsApiReporter(final URI cockpit, final String user, final String password) {
        this.bpmsApi = cockpit.resolve("/bpms/api/v1_1");
        this.authorization = "Basic " + Base64.getEncoder()
                .encodeToString((user + ":" + password).getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Registers the module, so the members of the groups may load it. The cockpit needs the address
     * of the module, although nobody answers there in this test.
     */
    public void registerTheModuleFor(final String... groups) {
        report("/workflow-module/" + WORKFLOW_MODULE, """
                { "id": "%s", "uri": "http://localhost:1/%s", "accessibleToGroups": %s }
                """.formatted(WORKFLOW_MODULE, WORKFLOW_MODULE, jsonList(List.of(groups))));
    }

    /**
     * Reports a new user task and answers its id.
     *
     * @param whoMayWorkOnIt the fields of the task that name persons and groups, as JSON without
     *     the braces, for example {@code "assignee": "mary"}
     */
    public String reportUserTask(final String whoMayWorkOnIt) {
        final var userTaskId = newId("task");
        report("/usertask/created", """
                {
                  "id": "%s",
                  "userTaskId": "%s",
                  "timestamp": "%s",
                  "workflowModuleId": "%s",
                  "bpmnProcessId": "loan-approval",
                  "taskDefinition": "check",
                  "title": { "en": "Check the loan", "de": "Kredit prüfen" },
                  "workflowTitle": { "en": "Loan approval", "de": "Kreditfreigabe" },
                  "uiUriPath": "/",
                  "uiUriType": "ES_MODULES",
                  %s
                }
                """.formatted(newId("event"), userTaskId, OffsetDateTime.now(), WORKFLOW_MODULE, whoMayWorkOnIt));
        return userTaskId;
    }

    /**
     * Reports a new case and answers its id.
     *
     * @param whoMaySeeIt the fields of the case that name persons and groups, as JSON without the
     *     braces, for example {@code "accessibleToUsers": ["mary"]}
     */
    public String reportWorkflow(final String whoMaySeeIt) {
        final var workflowId = newId("workflow");
        report("/workflow/created", """
                {
                  "id": "%s",
                  "workflowId": "%s",
                  "timestamp": "%s",
                  "workflowModuleId": "%s",
                  "bpmnProcessId": "loan-approval",
                  "title": { "en": "Loan approval", "de": "Kreditfreigabe" },
                  "uiUriPath": "/",
                  "uiUriType": "ES_MODULES",
                  %s
                }
                """.formatted(newId("event"), workflowId, OffsetDateTime.now(), WORKFLOW_MODULE, whoMaySeeIt));
        return workflowId;
    }

    private void report(final String path, final String body) {
        final var request = HttpRequest.newBuilder(URI.create(bpmsApi + path))
                .header("Authorization", authorization)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        final HttpResponse<String> answer;
        try {
            answer = client.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException failed) {
            throw new IllegalStateException("The report to " + path + " failed", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The report to " + path + " was interrupted", interrupted);
        }
        if (answer.statusCode() / 100 != 2) {
            throw new IllegalStateException("The BPMS API refused " + path + " with " + answer.statusCode() + ": " + answer.body());
        }
    }

    private static String newId(final String kind) {
        return kind + "-" + UUID.randomUUID();
    }

    private static String jsonList(final List<String> values) {
        return values.stream().map(value -> "\"" + value + "\"").collect(Collectors.joining(", ", "[", "]"));
    }

}
