package com.acme.bank.audit;

import java.util.Optional;

/**
 * The person who causes the change which is being made on this thread.
 *
 * <p>
 * Envers writes the revision when the transaction commits, and it asks for the person at that
 * moment, so the person has to be bound around the call which opens the transaction and removed
 * after it. Nothing is bound on the threads of the process engine and of the timers, so what they
 * change is the change of the system.
 * </p>
 */
public final class ChangeBeingMade {

  private static final ThreadLocal<String> PERSON = new ThreadLocal<>();

  private ChangeBeingMade() {
  }

  /**
   * Binds the person to this thread.
   *
   * @param person The user name, or {@code null} for nobody.
   */
  public static void by(
      final String person) {

    if (person == null) {
      PERSON.remove();
    } else {
      PERSON.set(person);
    }

  }

  /** Removes the person from this thread. */
  public static void done() {

    PERSON.remove();

  }

  /**
   * Who causes the change.
   *
   * @return The user name, or empty if no person does.
   */
  public static Optional<String> person() {

    return Optional.ofNullable(PERSON.get());

  }

}
