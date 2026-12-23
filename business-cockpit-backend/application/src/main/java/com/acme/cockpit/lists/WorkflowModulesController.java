package com.acme.cockpit.lists;

import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.workflowmodules.WorkflowModuleVisibility;
import io.vanillabp.cockpit.workflowmodules.api.v1.AbstractWorkflowModulesGuiApiController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The workflow modules the user may load. It is no list on a screen: the module loader of the user
 * interface asks it once at the start, and without it no part of a module loads.
 *
 * <p>A module is listed for a member of one of the groups it registered.
 */
@RestController
@RequestMapping(path = "/gui/api/v1")
public class WorkflowModulesController extends AbstractWorkflowModulesGuiApiController {

    @Override
    protected WorkflowModuleVisibility workflowModulesVisibleTo(final UserDetails currentUser) {
        return WorkflowModuleVisibility.modulesAddressedTo(currentUser);
    }

}
