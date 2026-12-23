package com.acme.bank;

import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.Import;

import com.acme.bank.loanmaintenance.QuietCreditChecks;

/**
 * A workflow module is a JAR and cannot be started on its own, so testing it means bringing
 * a minimal application along. This is that application, and like the
 * {@code TestApplication} of the other projects it scans nothing.
 *
 * <p>
 * A module which publishes itself brings an auto-configuration, and that is how a consumer
 * gets its beans. Booting it here through a component scan instead would test a wiring
 * nobody uses - and it would register every bean twice, once under the name the scan derives
 * and once under the name the module's own generator gives it.
 * </p>
 *
 * <p>
 * {@code @EnableAutoConfiguration} is what makes the module's auto-configuration apply,
 * together with the database, the transaction manager and the BPMS adapter the test needs.
 * </p>
 */
@SpringBootConfiguration
@EnableAutoConfiguration
// The module asks loan-approval for its credit checks. This application has no loan-approval, so the
// other side of the interface is a stand-in which takes the question and never answers.
@Import(QuietCreditChecks.class)
public class ModuleTestApplication {
}
