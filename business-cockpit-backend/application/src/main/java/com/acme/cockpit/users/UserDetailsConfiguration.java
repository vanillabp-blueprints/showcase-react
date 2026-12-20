package com.acme.cockpit.users;

import io.vanillabp.cockpit.support.security.jwt.JwtUserDetailsProvider;
import io.vanillabp.cockpit.support.security.usercontext.UserDetails;
import io.vanillabp.cockpit.support.security.usercontext.UserDetailsProvider;
import io.vanillabp.cockpit.support.security.usercontext.UserDirectoryService;
import io.vanillabp.cockpit.users.model.Group;
import io.vanillabp.cockpit.users.model.Person;
import io.vanillabp.cockpit.users.model.PersonAndGroupApiMapper;
import io.vanillabp.cockpit.users.model.PersonAndGroupMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The beans about users which the library asks for and does not bring. Without them the cockpit
 * does not start.
 *
 * <p>The users and their groups come from the user directory of the library, for Keycloak, which
 * {@code business-cockpit.user-directory} configures. So the application writes no
 * {@link UserDirectoryService} of its own: the cockpit does not start with two.
 */
@Configuration
public class UserDetailsConfiguration {

    /**
     * Reads the user from the login token. The token carries no groups, so the library asks the
     * user directory for them on every request.
     */
    @Bean
    public UserDetailsProvider userDetailsProvider() {
        return new JwtUserDetailsProvider();
    }

    /** Turns a user or a group into the person and the group the GUI API answers. */
    @Bean
    public PersonAndGroupApiMapper personsAndGroupsOfTheGuiApi(final UserDirectoryService people) {
        return new PersonAndGroupApiMapper() {

            @Override
            public io.vanillabp.cockpit.gui.api.v1.Person userToApiPerson(final UserDetails user) {
                if (user == null) {
                    return null;
                }
                return new io.vanillabp.cockpit.gui.api.v1.Person()
                        .id(user.getId())
                        .email(user.getEmail())
                        .display(user.getDisplay())
                        .displayShort(user.getDisplayShort());
            }

            @Override
            public io.vanillabp.cockpit.gui.api.v1.Person personToApiPerson(final Person person) {
                return person == null ? null : toApiPerson(person.getId());
            }

            @Override
            public io.vanillabp.cockpit.gui.api.v1.Person toApiPerson(final String personId) {
                return people.getUser(personId)
                        .map(this::userToApiPerson)
                        .orElse(null);
            }

            @Override
            public io.vanillabp.cockpit.gui.api.v1.Group groupToApiGroup(final Group group) {
                return authorityToApiGroup(group.getId());
            }

            @Override
            public io.vanillabp.cockpit.gui.api.v1.Group authorityToApiGroup(final String authority) {
                return new io.vanillabp.cockpit.gui.api.v1.Group()
                        .id(authority)
                        .display(authority);
            }

        };
    }

    /**
     * Turns a user or a group into the person and the group the cockpit stores with a task. The
     * search of a list reads the full text, and the sort of a column reads the sort value.
     */
    @Bean
    public PersonAndGroupMapper personsAndGroupsOfTheStorage() {
        return new PersonAndGroupMapper() {

            @Override
            public Person toModelPerson(final String personId) {
                final var person = new Person();
                person.setId(personId);
                person.setFulltext(personId);
                person.setSort(personId);
                return person;
            }

            @Override
            public Person toModelPerson(final UserDetails user) {
                final var person = new Person();
                person.setId(user.getId());
                person.setFulltext(user.getDisplay());
                person.setSort(user.getDisplay());
                return person;
            }

            @Override
            public Group toModelGroup(final String groupId) {
                final var group = new Group();
                group.setId(groupId);
                group.setFulltext(groupId);
                group.setSort(groupId);
                return group;
            }

        };
    }

}
