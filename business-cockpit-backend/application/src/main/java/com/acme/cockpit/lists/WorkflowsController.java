package com.acme.cockpit.lists;

import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.workflowlist.WorkflowVisibility;
import io.vanillabp.cockpit.workflowlist.api.v1.AbstractWorkflowListGuiApiController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The case list of the screen {@code /workflows}, its count and the page of a single case.
 *
 * <p>It shows the cases a workflow module addressed to the user, by the user's id or by one of the
 * user's groups.
 */
@RestController
@RequestMapping(path = "/gui/api/v1")
public class WorkflowsController extends AbstractWorkflowListGuiApiController {

    @Override
    protected WorkflowVisibility workflowsVisibleTo(final UserDetails currentUser) {
        return WorkflowVisibility.workflowsAddressedTo(currentUser);
    }

}
