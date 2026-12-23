package com.acme.bank.loanmaintenance.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurationExcludeFilter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.ComponentScan.Filter;
import org.springframework.context.annotation.FilterType;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;

import java.time.Clock;
import java.time.ZoneId;

import com.acme.bank.loanmaintenance.Service;

/**
 * The workflow module wires itself. An application which depends on it does nothing else.
 *
 * <p>
 * The application sits in another package, so its component scan does not reach the module. The
 * module says what it brings: its beans, its aggregate and the repository. Every scan names the
 * package of the module by {@link Service}. The beans carry the module id in their names, because
 * the other workflow module of the application has classes with the same names.
 * </p>
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
@ComponentScan(
    basePackageClasses = Service.class,
    nameGenerator = LoanMaintenanceBeanNameGenerator.class,
    // The scan reaches this class as well. Registered twice, it would be applied twice.
    excludeFilters = @Filter(type = FilterType.CUSTOM, classes = AutoConfigurationExcludeFilter.class))
@EntityScan(basePackageClasses = Service.class)
@EnableJpaRepositories(
    basePackageClasses = Service.class,
    nameGenerator = LoanMaintenanceBeanNameGenerator.class)
@EnableConfigurationProperties(LoanMaintenanceProperties.class)
public class LoanMaintenanceAutoConfiguration {

  /** All times of the bank are Vienna time. */
  private static final ZoneId BANK_TIME = ZoneId.of("Europe/Vienna");

  /** The id of this workflow module: resource directory, REST path and the name for the cockpit. */
  public static final String WORKFLOW_MODULE_ID = "loan-maintenance";

  /**
   * The clock of the module. The application can bring a clock of its own, and the other workflow
   * module of an application may bring one: there is one clock for all of them.
   *
   * @return A clock in Vienna time.
   */
  @Bean
  @ConditionalOnMissingBean
  public Clock clock() {

    return Clock.system(BANK_TIME);

  }

}
