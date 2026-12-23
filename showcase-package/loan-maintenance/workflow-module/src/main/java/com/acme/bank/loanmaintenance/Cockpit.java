package com.acme.bank.loanmaintenance;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialCurrentUserApi;
import io.vanillabp.cockpit.gui.api.v1.client.model.Group;

/**
 * Asks the Business Cockpit who sent the request which is being answered.
 *
 * <p>
 * A form of this module runs in the browser inside the cockpit and calls the module through the
 * cockpit, which forwards the cookie of the user's login. The module does not check the login
 * itself and keeps no user directory. It asks the official GUI API of the cockpit ({@code GET
 * /app/current-user}) with the cookie of the request, and the cockpit answers for the user who is
 * logged in: the user name and the groups. The library of the GUI API client hands the cookie on
 * by itself, so nothing here touches a cookie.
 * </p>
 *
 * <p>
 * Without an answer nobody is logged in. That is also the case when the cockpit does not answer,
 * or when the application did not set the address of the cockpit
 * ({@code spring.http.serviceclient.official-gui-api.base-url}). A rule that protects something
 * never lets somebody in because it could not ask.
 * </p>
 */
@Component
public class Cockpit {

  /**
   * The user the cockpit says is logged in.
   *
   * @param id     The user name.
   * @param groups The ids of the groups of the user.
   */
  public record LoggedInUser(
      String id,
      Set<String> groups) {
  }

  private final ObjectProvider<OfficialCurrentUserApi> currentUser;

  /**
   * Takes the client of the official GUI API. It is there only if the application sets the
   * address of the cockpit.
   *
   * @param currentUser Who sent the request.
   */
  public Cockpit(
      final ObjectProvider<OfficialCurrentUserApi> currentUser) {

    this.currentUser = currentUser;

  }

  /**
   * Who sent the request, or nobody.
   *
   * @return The user, or empty if the cockpit does not know one.
   */
  public Optional<LoggedInUser> loggedIn() {

    final var cockpit = currentUser.getIfAvailable();
    if (cockpit == null) {
      return Optional.empty();
    }

    try {
      return Optional
          .ofNullable(cockpit
              .currentUser()
              .getBody())
          .filter(user -> user.getId() != null)
          .map(user -> new LoggedInUser(
              user.getId(),
              Optional
                  .ofNullable(user.getGroups())
                  .orElse(List.of())
                  .stream()
                  .map(Group::getId)
                  .collect(Collectors.toUnmodifiableSet())));
    } catch (RestClientException e) {
      // 401 if nobody is logged in, or no answer at all.
      return Optional.empty();
    }

  }

  /**
   * The user who sent the request, if the user is a member of the group.
   *
   * @param group The id of the group, for example {@code ADVISORS}.
   * @return The user.
   * @throws ResponseStatusException With 403 if nobody is logged in or the user is not a member.
   */
  public LoggedInUser requireMemberOf(
      final String group) {

    return loggedIn()
        .filter(user -> user
            .groups()
            .contains(group))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
            "Only members of the group " + group + " may do this."));

  }

  /**
   * The user who sent the request, if the user is a member of the group or worked on the task
   * before. Somebody who worked on a task may read it for good, also after leaving the group.
   *
   * @param group    The id of the group which may work on the task.
   * @param workedOn Whether a user, by name, worked on the task.
   * @return The user.
   * @throws ResponseStatusException With 403 if nobody is logged in, or the user is neither a member nor a worker.
   */
  public LoggedInUser requireMemberOrWorker(
      final String group,
      final Predicate<String> workedOn) {

    return loggedIn()
        .filter(user -> user
            .groups()
            .contains(group) || workedOn.test(user.id()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
            "Only members of the group " + group + " and those who worked on the task may read it."));

  }

  /**
   * The user who sent the request, if the user is a member of at least one of the groups.
   *
   * @param groups The ids of the groups, for example the ones whose members see a loan request.
   * @return The user.
   * @throws ResponseStatusException With 403 if nobody is logged in or the user is in none of them.
   */
  public LoggedInUser requireMemberOfOneOf(
      final Collection<String> groups) {

    return loggedIn()
        .filter(user -> groups
            .stream()
            .anyMatch(user.groups()::contains))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
            "Only members of one of the groups " + groups + " may do this."));

  }

}
