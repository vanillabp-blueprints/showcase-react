> Please create the application "showcase" as described in PROMPT.md in the directory showcase-package of this workspace.

...

> You have added your own class SuppressOutputExtension, although the vanillabp skill told you to use the given of
> io.vanillabp.test-utils. Please remove your implementation an add the annotations in the right order as highlighted in the skill.

...

> There are still tests producing noise output. Please use the suppress-annotations for all test-classes:
> 
> 2026-11-28T20:28:05.167+01:00  INFO 3447590 --- [           main] t.c.s.AnnotationConfigContextLoaderUtils : Could not detect default configuration classes for test class [com.acme.bank.loanapproval.ProcessDriverIT]: ProcessDriverIT does not declare any static, non-private, non-final, nested classes annotated with @Configuration.
> 2026-11-28T20:28:05.169+01:00  INFO 3447590 --- [           main] .b.t.c.SpringBootTestContextBootstrapper : Found @SpringBootConfiguration com.acme.bank.ModuleTestApplication for test class com.acme.bank.loanapproval.ProcessDriverIT
> 2026-11-28T20:28:05.171+01:00  INFO 3447590 --- [           main] t.c.s.AnnotationConfigContextLoaderUtils : Could not detect default configuration classes for test class [com.acme.bank.loanapproval.ProcessDriverIT]: ProcessDriverIT does not declare any static, non-private, non-final, nested classes annotated with @Configuration.
> 2026-11-28T20:28:05.173+01:00  INFO 3447590 --- [           main] t.c.s.AnnotationConfigContextLoaderUtils : Could not detect default configuration classes for test class [com.acme.bank.loanapproval.ScenarioTest]: ScenarioTest does not declare any static, non-private, non-final, nested classes annotated with @Configuration.
> 2026-11-28T20:28:05.174+01:00  INFO 3447590 --- [           main] t.c.s.AnnotationConfigContextLoaderUtils : Could not detect default configuration classes for test class [com.acme.bank.WorkflowModuleTest]: WorkflowModuleTest does not declare any static, non-private, non-final, nested classes annotated with @Configuration.
> 2026-11-28T20:28:05.175+01:00  INFO 3447590 --- [           main] .b.t.c.SpringBootTestContextBootstrapper : Found @SpringBootConfiguration com.acme.bank.ModuleTestApplication for test class com.acme.bank.loanapproval.ProcessDriverIT

....
