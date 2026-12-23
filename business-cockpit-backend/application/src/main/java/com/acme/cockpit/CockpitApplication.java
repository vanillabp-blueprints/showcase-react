package com.acme.cockpit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * The Business Cockpit of ACME.
 *
 * <p>The auto-configurations of the library {@code business-cockpit} bring the services, the GUI
 * API and the BPMS API, because the dependency is there. This package lies outside
 * {@code io.vanillabp.cockpit}, so the component scan never picks up classes of the library a
 * second time.
 */
@SpringBootApplication
public class CockpitApplication {

    public static void main(final String... args) {
        SpringApplication.run(CockpitApplication.class, args);
    }

}
