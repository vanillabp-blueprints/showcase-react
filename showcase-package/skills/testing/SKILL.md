---
name: testing
description: Testing strategy and test patterns for Java and TypeScript projects. Acceptance or end-to-end tests first for everything a user touches, integration tests for the rest, unit tests for edge cases. Coverage is measured separately per platform or runtime, with a gate that breaks the build. Shared test utilities handle output suppression, coverage in forked processes and free ports. Use whenever you write, plan or review tests.
---

# Testing strategy and patterns

## The test pyramid, with features first

1. **Acceptance tests (end-to-end) are the preferred kind.** Write one per feature, and one
   per variation of it that a user can see: each overload of a public API, each
   configuration option, each failure policy. A feature is proven by its acceptance test,
   not by unit coverage. 100% unit coverage is worth nothing if the parts do not work
   together.
2. **Integration tests** cover the rest. They usually give good coverage on their own and
   leave only edge cases.
3. **Unit tests** cover edge cases and code paths that almost never run in practice.

"What a user touches" means everything the user of the code sees: the public API,
annotations, configuration keys, HTTP endpoints, the UI, and startup and error messages.

## Who is the user? Test at the public boundary

- **An application:** the user is a person or a client system. End-to-end means a booted
  application, called through its real entry points (HTTP, UI, messages), with real or
  realistic dependencies.
- **A library or module:** the user is the code that calls it. Test at the public boundary
  of the module, against real dependencies where you can: an embedded database, a container
  started by Testcontainers, an in-memory version of an external system. Test internal
  classes directly only for edge cases.
- **A module that implements an interface somebody else defines:** that interface is the
  boundary. Most user-level behaviour is already tested by the code that defines the
  interface. Add a full end-to-end test only as an example (one flow from start to finish),
  or where it really adds something. Do not copy every user-level test into every
  implementation.
- **But DO copy the example flow for each platform.** If a module supports more than one
  platform or runtime (for example Spring Boot and Quarkus, or Node and the browser), the
  end-to-end flow runs on EACH of them, against the real dependency. A correct shared core
  says nothing about whether a platform's glue code ever calls it. This duplication is on
  purpose.

## Coverage: more than 90% of instructions, per platform

The target is **more than 90% instruction coverage, per platform, measured separately**.
The build breaks below 85. That is the floor, not the target. A report between 85 and 90
passes but still names a gap somebody owes a test for. Never lower either number to make a
build pass.

Measure instructions (or statements in TypeScript), not lines. Instruction coverage is the
number on JaCoCo's index page and in a coverage badge. It does not move when code is only
reformatted, while line coverage depends on how the compiler counts lines.

- **One aggregate report per platform.** The Spring Boot report covers the shared core plus
  the Spring modules and Spring tests. The Quarkus report covers the same core plus the
  Quarkus modules and Quarkus tests. **A Spring test must never be the reason Quarkus code
  counts as covered.** That is the whole point of the split. The same applies to any pair
  of runtimes.
- **The number shows how complete the end-to-end tests are. It is not a code quality
  score.** Every documented feature is run on EVERY platform, so that "the parts work" is
  never mistaken for "the whole works". Core code that one platform's tests never reach is
  exactly the features that platform never runs.
- So **never feed the execution data of one platform into the other platform's report**,
  however tempting it is when a number is low. It raises the number and destroys the only
  thing the number is good for. A low number on one platform is the signal working.
- **Reading the gap:** compare the CSV reports of both platforms class by class. Where a
  class of the shared core is high on one platform and low on the other, the difference
  names the features the second platform never runs. That list is the work order.
- **JaCoCo setup:** pass the agent through `@{argLine}` (or a property such as
  `@{jacoco.agent}`) in the Surefire and Failsafe `argLine`. Exclude test packages from the
  report. Report modules list the covered artifacts as dependencies. For TypeScript, use the
  coverage provider of the test runner (for example Vitest or Jest with `v8` or
  `istanbul`) with one report per runtime.
- **Every module that produces coverage data must be in the report of its platform.**
  Forgetting one is invisible: everything covered ONLY by that module's tests counts as
  missed, and the number then asks for tests which already exist.
- **The gate:** build a small gate module last. It reads the published per-platform
  reports, breaks the build below the threshold (one property in the root build file, in
  percent), and checks that every module which produces coverage data is part of a report.
  JaCoCo's own `check` goal cannot do this: it judges one module's classes against one data
  file, while both numbers come from aggregated reports. Reading the published report keeps
  the report and the gate from disagreeing.
- A module whose data belongs to no report is a decision, not an oversight. Name it in the
  gate's list of exceptions together with the reason. The same holds for production code
  left out of the reports on purpose, for example code that exists only for IDE analysis
  and can never run.

## Shared test utilities

Keep a small test utility module that every test module depends on. It provides at least
the following.

- **An output suppression extension on EVERY test class.** It buffers stdout and stderr and
  prints them **only when the test fails**, so build logs stay clean. In JUnit 5 it must be
  the **FIRST** class-level extension, above `@Testcontainers`. JUnit registers extensions in
  the order they are written, so a Testcontainers extension listed first starts its
  container, and logs it, before anything captures output. A convention test in the gate
  module can check both rules for every test class. Some output starts even earlier than
  the first callback: Docker detection, an image pull, the Testcontainers reaper. No
  extension reaches that. Set `org.testcontainers`, `tc` and `com.github.dockerjava` to
  `WARN` in `logback-test.xml` for it.
- **Keep log levels at `INFO` in tests.** A record a level drops reaches no handler and so
  no capture, and a red build would then show nothing. Some frameworks boot an application
  in a log context of their own that the extension cannot capture. Where that output is
  large, redirect test output to files and let CI upload those files when a build fails.
- **One written exception.** A test class whose printed line IS its result (for example the
  gate test that prints the coverage of both platforms) carries an annotation such as
  `@PrintsWhenPassing("reason")` instead of the suppression. The annotation demands a
  reason, so a second exception needs a reason of the same weight. A mock that warns or a
  container that boots is noise and gets suppressed.
- **Background output.** A second annotation suppresses output from background threads
  (containers, database drivers) that print after the class has finished.
- **Captured output as a parameter.** The extension also injects the captured output, so a
  test can **assert log content**. This is the right way to test startup and validation
  messages.
- **Coverage in forked JVMs.** A helper which passes the JaCoCo agent on to a forked JVM.
  Without it, a test that starts the application in its own process (for example
  `QuarkusProdModeTest` through `setJVMArgs(...)`) produces no coverage.
- **Free ports.** A helper which hands out one free port per test JVM, not one per call.
- **Test application builders.** Helpers which build a test application with extra or
  hidden classpath resources, so a scenario does not need its own build module.

## Patterns (read real examples in the repository before you write new tests)

- **Spring, focused context:** `ApplicationContextRunner` with explicit
  `AutoConfigurations.of(...)` and `withUserConfiguration(...)`. It boots exactly the
  configuration under test. Use it for discovery, wiring and validation tests, where a full
  boot would start lifecycles you do not want.
- **Spring, end-to-end:** `@SpringBootTest` with a real test application and a real or
  embedded database. Transaction, rollback and recovery tests belong here, including tests
  that restart the context to prove recovery.
- **Quarkus, CDI level:** `QuarkusExtensionTest` (`@RegisterExtension`) with
  `.withApplicationRoot(jar -> jar.addAsResource("application.yaml").addClass(...))`. The
  application's class loader loads the test class itself. So a helper called from a static
  field of the test class must be added with `addClass` too, or the class fails to load with
  `NoClassDefFoundError`.
- **Quarkus, end-to-end:** `QuarkusProdModeTest` with the coverage agent in `setJVMArgs`,
  `setRun(true)`, and `quarkus.http.port` from the free port helper. The test application
  can expose small **`introspect/...` REST endpoints** that report internal state, and the
  test asserts them with RestAssured.
- **TypeScript:** test the public module or the HTTP API the way a caller uses it.
  Generate API clients from the OpenAPI spec instead of writing requests by hand, and run
  browser end-to-end tests (for example Playwright) against a running backend.
- **Test doubles:** an in-memory double of an external system is the main vehicle for
  testing your own features. Give it listener hooks and recording beans that observe calls
  and can fail them on purpose, so retry paths can be tested.
- **Real dependencies:** embedded databases are cheap, so use them freely. Start
  containers through Testcontainers with `@Testcontainers(disabledWithoutDocker = true)`.
- **A context with background workers needs `@DirtiesContext` on the class, and its own
  database or container.** Spring caches every test context until the JVM exits, and all
  test classes of a module share one fork. A context which outlives its test keeps
  working: a scheduler polls the database the next classes use, a message consumer polls a
  broker that Testcontainers already stopped. That piles up into timeouts and into two
  contexts taking each other's work. Classes which share one context on purpose (identical
  `@SpringBootTest`, no `@DynamicPropertySource`) stay without the annotation, because it
  would rebuild their context between classes.
- **A test scenario gets its own identity.** Where a framework discovers components from
  the classpath, all tests of one build module share one classpath. Two scenarios with the
  same id or the same resource folder then pick up each other's components. So a new
  scenario brings its own id, its own resource folder and its own configuration file, and
  that file configures only that scenario. Do not answer the symptom with a stub for the
  other scenario's component. That couples the two, and the next change breaks a test
  nobody touched.
- **A call observed is not the work finished.** A listener hook often runs INSIDE an
  asynchronous dispatch, and the dispatcher marks the entry done one step later. A test
  which acts again right after the listener fired can meet an entry that is still pending.
  The result is red on a loaded machine and green on the next run. That looks flaky. It is
  not. An assertion about duplicates or retries therefore waits for the STORE, until
  nothing of that key is left pending, never for the listener. A longer timeout is not the
  fix. Where a test acts against a pending entry on purpose, it says so in a comment,
  because both cases look the same from outside.
- **A negative assertion on a message is paired with a positive one in the same class.** A
  test which asserts that some wording is NOT in the output stops checking anything once
  that wording changes, and it stays green: the sentence no longer exists, so of course it
  is absent. A positive assertion in the same place goes red instead, which leads whoever
  changed the message to the negative one next to it. So the case which SHOULD report
  asserts the sentence, the case which should not asserts its absence, and both quote it in
  the same words. Two things are not this rule: asserting that a secret or a raw value does
  not leak into a message (there is no positive twin, the absence is the point), and a
  phrase taken from a constant instead of typed out, which a rename carries along.
- **Status codes are named by meaning.** Assert `HttpStatus.NOT_FOUND` or
  `StatusCodes.NOT_FOUND`, not `404`. The reader sees what is expected without a lookup,
  and a typo in a number is not caught by the compiler.
- **Shared test beans are reset by the test which changed them** (`@AfterEach`), not only
  in the next class's `@BeforeEach`. Run Surefire and Failsafe in `alphabetical` order so
  CI runs in the same order as a local build. A stub answer left behind still breaks
  whoever runs next.
- **Test names read like small sentences.** A test class names the behaviour under test,
  such as `ExpiredSessionIsRejectedIT`, never a ticket number.

## Checklist for a test plan

1. One acceptance test per feature and per variation a user can see (API overload,
   configuration option, failure policy), on EVERY platform where the feature exists.
2. A module that implements somebody else's interface: assertions at that interface against
   the real dependency or a faithful double, and one example end-to-end flow per platform.
3. Rollback, retry and recovery tests where transactions or at-least-once delivery are
   involved, with every precondition read from the store, not from a listener.
4. Tests of startup and validation messages assert the CONTENT (configuration keys
   included) through captured output, and every sentence one of them excludes is asserted
   positively somewhere in the same class.
5. Read the per-platform coverage reports afterwards. Fill gaps with integration tests
   first and unit tests for the remaining edges. Target more than 90% per platform; the
   build breaks below 85.
6. Every test class: output suppression (one written exception at most). Forked JVMs:
   coverage forwarding. Ports: the free port helper.
7. A new test scenario: its own id, its own resources, and nothing it borrows from another
   scenario.
