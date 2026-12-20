package com.acme.cockpit;

import static com.acme.cockpit.CockpitWithKeycloak.cockpit;
import static org.assertj.core.api.Assertions.assertThat;

import com.acme.cockpit.simulator.BpmsApiReporter;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.function.Predicate;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;

/**
 * Every list of {@code Q-LIST-CONTROLLERS} shows each test user only what that user may see. A
 * simulated workflow module reports the user tasks and cases through the BPMS API first, then the
 * test users of {@code keycloak/realm.json} log in and read the lists through the GUI API.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class ListsIT {

    /** Each user's password is the user id, as in {@code keycloak/realm.json}. */
    private static final String JANE = "jane";

    private static final String MARY = "mary";

    private static final String JOHN = "john";

    /** The cockpit takes a report in and stores it a moment later. */
    private static final Duration TIME_TO_STORE_A_REPORT = Duration.ofSeconds(20);

    private static String taskOfRiskAssessment;

    private static String taskAssignedToMary;

    private static String taskNamingJane;

    private static String taskOfCustomerService;

    private static String caseOfLoanApproval;

    private static String caseOfMary;

    @BeforeAll
    static void reportTheTasksAndCasesOfAModule() {
        CockpitWithKeycloak.start();
        final var module = new BpmsApiReporter(cockpit("/"), "workflow-modules", "reporting-secret");
        module.registerTheModuleFor("LOAN_OFFICERS");
        taskOfRiskAssessment = module.reportUserTask("\"candidateGroups\": [\"RISK_ASSESSMENT\"]");
        taskAssignedToMary = module.reportUserTask("\"assignee\": \"mary\"");
        taskNamingJane = module.reportUserTask("\"candidateUsers\": [\"jane\"]");
        taskOfCustomerService = module.reportUserTask("\"candidateGroups\": [\"CUSTOMER_SERVICE\"]");
        caseOfLoanApproval = module.reportWorkflow("\"accessibleToGroups\": [\"LOAN_APPROVAL\"]");
        caseOfMary = module.reportWorkflow("\"accessibleToUsers\": [\"mary\"]");
    }

    @AfterAll
    static void stopEverything() {
        CockpitWithKeycloak.stop();
    }

    @Test
    void BE_004_all_tasks_shows_jane_her_groups_and_her_own_tasks() {
        final var jane = loggedIn(JANE);

        final var allTasks = waitForTheList(jane, "/gui/api/v1/usertask", body -> body.contains(taskNamingJane));

        assertThat(allTasks).contains(taskOfRiskAssessment, taskNamingJane)
                .doesNotContain(taskAssignedToMary, taskOfCustomerService);
    }

    @Test
    void BE_004_my_tasks_shows_only_what_is_the_users_own() {
        final var jane = loggedIn(JANE);

        final var myTasks = waitForTheList(jane, "/gui/api/v1/current-user/usertask", body -> body.contains(taskNamingJane));

        assertThat(myTasks).doesNotContain(taskOfRiskAssessment, taskAssignedToMary, taskOfCustomerService);
        final var mary = loggedIn(MARY);
        assertThat(waitForTheList(mary, "/gui/api/v1/current-user/usertask", body -> body.contains(taskAssignedToMary)))
                .doesNotContain(taskNamingJane);
    }

    @Test
    void BE_004_the_case_list_shows_the_cases_addressed_to_the_user() {
        final var jane = loggedIn(JANE);
        final var mary = loggedIn(MARY);

        assertThat(waitForTheList(jane, "/gui/api/v1/workflow", body -> body.contains(caseOfLoanApproval)))
                .doesNotContain(caseOfMary);
        assertThat(waitForTheList(mary, "/gui/api/v1/workflow", body -> body.contains(caseOfMary)))
                .doesNotContain(caseOfLoanApproval);
    }

    @Test
    void BE_004_the_modules_are_listed_for_the_members_of_their_groups() {
        assertThat(get(loggedIn(JANE), "/gui/api/v1/workflow-module").body()).contains(BpmsApiReporter.WORKFLOW_MODULE);
        assertThat(get(loggedIn(JOHN), "/gui/api/v1/workflow-module").body()).doesNotContain(BpmsApiReporter.WORKFLOW_MODULE);
    }

    @Test
    void COL_021_each_fixed_column_of_the_task_list_sorts_by_its_path_without_a_400() {
        final var jane = loggedIn(JANE);
        // the sort paths of the fixed columns of Q-TASK-COLUMNS, as the user interface sends them
        final var pathsOfTheFixedColumns = List.of("id", "businessId", "workflowTitle.en", "title.en", "dueDate",
                "assignee.sort,assignee.id", "candidateUsers.sort,candidateUsers.id", "note", "followUpDate", "endedAt");

        for (final var path : pathsOfTheFixedColumns) {
            final var sorted = post(jane, "/gui/api/v1/usertask",
                    "{ \"pageNumber\": 0, \"pageSize\": 20, \"mode\": \"All\", \"sort\": \"" + path + "\" }");
            assertThat(sorted.statusCode()).as("sorted by " + path).isEqualTo(HttpStatus.OK.value());
        }
        assertThat(post(jane, "/gui/api/v1/usertask",
                "{ \"pageNumber\": 0, \"pageSize\": 20, \"mode\": \"All\", \"sort\": \"caseKind\" }").statusCode())
                .as("a path made up from the heading").isEqualTo(HttpStatus.BAD_REQUEST.value());
    }

    private static Browser loggedIn(final String user) {
        final var browser = new Browser();
        browser.logIn(user, user);
        return browser;
    }

    /** Reads the first page of a list until the last report of the test has arrived. */
    private static String waitForTheList(final Browser browser, final String path, final Predicate<String> isComplete) {
        final var giveUpAt = Instant.now().plus(TIME_TO_STORE_A_REPORT);
        final var mode = path.endsWith("/workflow") ? "All" : "OpenTasksWithFollowUp";
        while (true) {
            final var page = post(browser, path, "{ \"pageNumber\": 0, \"pageSize\": 100, \"mode\": \"" + mode + "\" }");
            assertThat(page.statusCode()).as(path).isEqualTo(HttpStatus.OK.value());
            if (isComplete.test(page.body()) || Instant.now().isAfter(giveUpAt)) {
                return page.body();
            }
            pause();
        }
    }

    private static void pause() {
        try {
            Thread.sleep(200);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The wait for the list was interrupted", interrupted);
        }
    }

    private static HttpResponse<String> get(final Browser browser, final String path) {
        return browser.get(cockpit(path), "application/json");
    }

    private static HttpResponse<String> post(final Browser browser, final String path, final String body) {
        return browser.send(HttpRequest.newBuilder(cockpit(path))
                .header(HttpHeaders.ACCEPT, "application/json")
                .header(HttpHeaders.CONTENT_TYPE, "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

}
