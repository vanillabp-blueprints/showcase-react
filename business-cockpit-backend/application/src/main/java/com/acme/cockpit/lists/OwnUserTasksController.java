package com.acme.cockpit.lists;

import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.tasklist.UserTaskVisibility;
import io.vanillabp.cockpit.tasklist.api.v1.AbstractUserTaskListGuiApiController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The list "My tasks" of the screen {@code /my-tasks} and its count.
 *
 * <p>It shows only what is the user's own: the tasks assigned to the user and the tasks naming the
 * user as a candidate. The tasks of the user's groups are not the user's own, so they stay out.
 */
@RestController
@RequestMapping(path = "/gui/api/v1/current-user")
public class OwnUserTasksController extends AbstractUserTaskListGuiApiController {

    @Override
    protected UserTaskVisibility userTasksVisibleTo(final UserDetails currentUser) {
        return UserTaskVisibility.onlyWhatIsTheUsersOwn(currentUser);
    }

}
