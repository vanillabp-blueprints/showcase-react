package com.acme.bank.audit;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialCurrentUserApi;

/**
 * The history of changes wires itself, as a workflow module does: its revision entity, its
 * reader of the history and the interceptor which names the person.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
@EntityScan(basePackageClasses = AuditedChange.class)
@Import({ ChangeLog.class, AuditAutoConfiguration.PersonOfTheRequest.class })
public class AuditAutoConfiguration {

  /** Where the users of the workflow modules write: the APIs of their user interfaces. */
  private static final String[] WRITING_APIS = { "/loan-approval/api/**", "/loan-maintenance/api/**" };

  /** Names the person of a request to the APIs of the workflow modules. */
  static class PersonOfTheRequest {

    @Bean
    WebMvcConfigurer personOfTheChange(
        final ObjectProvider<OfficialCurrentUserApi> currentUser) {

      return new WebMvcConfigurer() {

        @Override
        public void addInterceptors(
            final InterceptorRegistry registry) {

          registry
              .addInterceptor(new PersonOfTheChange(currentUser))
              .addPathPatterns(WRITING_APIS);

        }

      };

    }

  }

}
