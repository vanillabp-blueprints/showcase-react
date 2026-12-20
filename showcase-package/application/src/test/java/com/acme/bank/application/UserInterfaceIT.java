package com.acme.bank.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

@DisplayName("The application serves the parts of both modules, and the real cockpit loads them")
class UserInterfaceIT extends CockpitApplicationIT {

  private static final JsonMapper JSON = JsonMapper.builder().build();

  private static final HttpClient HTTP = HttpClient.newHttpClient();

  private static HttpResponse<String> get(
      final String address,
      final String cookie) throws IOException, InterruptedException {

    final var request = HttpRequest.newBuilder(URI.create(address)).GET();
    if (cookie != null) {
      request.header("Cookie", cookie);
    }
    return HTTP.send(request.build(), BodyHandlers.ofString());

  }

  @SuppressWarnings("unchecked")
  private static Map<String, String> entriesOf(
      final HttpResponse<String> manifest) {

    return (Map<String, String>) JSON.readValue(manifest.body(), Map.class).get("entries");

  }

  @Test
  @DisplayName("the manifest of loan-approval answers 200 with the entries the cockpit asks for")
  void manifestOfLoanApprovalAnswersThroughTheApplication() throws Exception {

    final var manifest = get(APPLICATION + "/loan-approval/bc-manifest.json", null);

    assertThat(manifest.statusCode()).isEqualTo(200);
    final var entries = entriesOf(manifest);
    assertThat(entries).containsKeys("Header", "StartForm", "CallCustomerForm", "UserTaskForm", "UserTaskList", "WorkflowList", "CreditCheckPage", "OverdraftPage");

    // The file an entry names is served below the module as well, as JavaScript.
    final var entry = get(APPLICATION + "/loan-approval/" + entries.get("UserTaskForm"), null);
    assertThat(entry.statusCode()).isEqualTo(200);
    assertThat(entry.headers().firstValue("Content-Type")).hasValueSatisfying(type -> assertThat(type).contains("javascript"));

  }

  @Test
  @DisplayName("the manifest of loan-maintenance answers 200 and names the entries of the button, the task form, the task list, the form of a loan at risk, the case page and the case list")
  void manifestOfLoanMaintenanceAnswersThroughTheApplication() throws Exception {

    final var manifest = get(APPLICATION + "/loan-maintenance/bc-manifest.json", null);

    assertThat(manifest.statusCode()).isEqualTo(200);
    assertThat(entriesOf(manifest).keySet()).containsExactlyInAnyOrder("Header", "StartReview", "UserTaskForm", "UserTaskList",
        "AssessLoanAtRiskForm", "PortfolioReviewPage", "WorkflowPage", "WorkflowList");

  }

  @Test
  @DisplayName("alice reaches the manifest through the cockpit, below /wm/loan-approval")
  void aliceLoadsTheManifestThroughTheCockpit() throws Exception {

    awaitModulesListedFor("alice", "loan-approval");

    final var manifest = get(CockpitStack.COCKPIT + "/wm/loan-approval/bc-manifest.json", BrowserLogin.cookieOf("alice"));

    assertThat(manifest.statusCode()).isEqualTo(200);
    assertThat(entriesOf(manifest)).containsKeys("Header", "StartForm", "UserTaskForm");

  }

  @Test
  @DisplayName("AC-07 the module refuses john, who has no group, a loan request through the cockpit")
  void johnIsRefusedALoanRequestThroughTheCockpit() throws Exception {

    awaitModulesListedFor("grace", "loan-approval", "loan-maintenance");

    assertThat(requestLoanThroughTheCockpit("john", "C-100001").statusCode()).isEqualTo(403);
    assertThat(requestLoanThroughTheCockpit("grace", "C-100001").statusCode())
        .as("grace is a risk manager and no advisor")
        .isEqualTo(403);

  }

  @Test
  @DisplayName("AC-07 the module lets alice, an advisor, past the check: it only complains about the customer number")
  void aliceIsLetPastTheCheck() throws Exception {

    awaitModulesListedFor("alice", "loan-approval");

    // A number in the wrong format is refused with 400 before core banking is asked, which is not
    // running in this test. The status shows that the check of the group let alice in.
    assertThat(requestLoanThroughTheCockpit("alice", "100001").statusCode()).isEqualTo(400);

  }

  private static HttpResponse<String> requestLoanThroughTheCockpit(
      final String user,
      final String customerNumber) throws IOException, InterruptedException {

    final var body = JSON.writeValueAsString(Map.of(
        "requestedBy", user,
        "customerNumber", customerNumber,
        "amount", 25000,
        "termMonths", 60,
        "purpose", "A new kitchen",
        "documents", java.util.List.of(Map.of("documentType", "PROOF_OF_INCOME", "archiveReference", "ARC-1"))));
    final var request = HttpRequest
        .newBuilder(URI.create(CockpitStack.COCKPIT + "/wm/loan-approval/api/loan-requests"))
        .header("Content-Type", "application/json")
        .header("Cookie", BrowserLogin.cookieOf(user))
        .POST(BodyPublishers.ofString(body))
        .build();
    return HTTP.send(request, BodyHandlers.ofString());

  }

}
