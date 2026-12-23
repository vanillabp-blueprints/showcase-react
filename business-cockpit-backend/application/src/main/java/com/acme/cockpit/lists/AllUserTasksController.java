package com.acme.cockpit.lists;

import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.tasklist.UserTaskVisibility;
import io.vanillabp.cockpit.tasklist.api.v1.AbstractUserTaskListGuiApiController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The list "All tasks" of the screen {@code /tasks} and its count.
 *
 * <p>It shows every user task the user may work on: the tasks assigned to the user, the tasks
 * naming the user or one of the user's groups as a candidate, and the tasks admitting the user.
 * A task which excludes the user as a candidate is left out, unless the user holds it.
 */
@RestController
@RequestMapping(path = "/gui/api/v1")
public class AllUserTasksController extends AbstractUserTaskListGuiApiController {

    @Override
    protected UserTaskVisibility userTasksVisibleTo(final UserDetails currentUser) {
        return UserTaskVisibility.everythingTheUserMayWorkOn(currentUser);
    }

}
