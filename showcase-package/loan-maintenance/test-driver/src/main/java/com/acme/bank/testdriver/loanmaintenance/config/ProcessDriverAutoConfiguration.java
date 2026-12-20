package com.acme.bank.testdriver.loanmaintenance.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurationExcludeFilter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.ComponentScan.Filter;
import org.springframework.context.annotation.FilterType;

import org.springframework.web.client.support.RestClientHttpServiceGroupConfigurer;

import com.acme.bank.loanmaintenance.api.client.LoanMaintenanceClientAutoConfiguration;
import com.acme.bank.testdriver.loanmaintenance.ActingAs;
import com.acme.bank.testdriver.loanmaintenance.ProcessDriver;

import lombok.extern.slf4j.Slf4j;

/**
 * Wires the process driver of the module only if {@code process-driver.enabled} is {@code true}.
 */
@Slf4j
@AutoConfiguration
@ConditionalOnBooleanProperty("process-driver.enabled")
@ComponentScan(
    basePackageClasses = ProcessDriver.class,
    nameGenerator = ProcessDriverBeanNameGenerator.class,
    // The scan reaches this class as well. Registered twice, it would be applied twice.
    excludeFilters = @Filter(type = FilterType.CUSTOM, classes = AutoConfigurationExcludeFilter.class))
@EnableConfigurationProperties(ProcessDriverProperties.class)
public class ProcessDriverAutoConfiguration {

  /**
   * Puts the cookie of the user the driver plays on every call of the API of the module. The
   * module asks the cockpit who sent the call, and the cockpit needs the cookie for it.
   *
   * @param actingAs The user the driver plays.
   * @return The configurer of the client of the API of the module.
   */
  @Bean
  RestClientHttpServiceGroupConfigurer theDriverPlaysAUserOfLoanMaintenance(
      final ActingAs actingAs) {

    return groups -> groups
        .filterByName(LoanMaintenanceClientAutoConfiguration.GROUP)
        .forEachClient((
            group,
            builder) -> builder.requestInterceptor(actingAs));

  }

  public ProcessDriverAutoConfiguration() {

    log.warn("The process driver of 'loan-maintenance' is on. It creates cases on request."
        + " Never switch it on in production.");

  }

}
