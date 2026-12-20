package com.acme.bank.audit;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.web.client.RestClientException;
import org.springframework.web.servlet.HandlerInterceptor;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialCurrentUserApi;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Binds the user who sent a request which may change data to the thread, for the length of the
 * request. The Business Cockpit says who it is, as it does for the workflow modules. A request
 * which brings no login, such as the answer of a surrounding system, binds nobody.
 */
class PersonOfTheChange implements HandlerInterceptor {

  private final ObjectProvider<OfficialCurrentUserApi> currentUser;

  PersonOfTheChange(
      final ObjectProvider<OfficialCurrentUserApi> currentUser) {

    this.currentUser = currentUser;

  }

  @Override
  public boolean preHandle(
      final HttpServletRequest request,
      final HttpServletResponse response,
      final Object handler) {

    if (isRead(request.getMethod())) {
      return true;
    }
    final var cockpit = currentUser.getIfAvailable();
    if (cockpit == null) {
      return true;
    }
    try {
      final var user = cockpit
          .currentUser()
          .getBody();
      ChangeBeingMade.by((user == null) ? null : user.getId());
    } catch (RestClientException nobodyIsLoggedIn) {
      ChangeBeingMade.done();
    }
    return true;

  }

  @Override
  public void afterCompletion(
      final HttpServletRequest request,
      final HttpServletResponse response,
      final Object handler,
      final Exception exception) {

    ChangeBeingMade.done();

  }

  private static boolean isRead(
      final String method) {

    return "GET".equals(method)
        || "HEAD".equals(method)
        || "OPTIONS".equals(method);

  }

}
