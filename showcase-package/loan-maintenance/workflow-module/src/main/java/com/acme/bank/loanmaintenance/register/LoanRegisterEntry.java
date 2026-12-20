package com.acme.bank.loanmaintenance.register;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * One loan in the register of paid-out loans. A loan enters it when {@code loan-approval} has paid
 * it out. The portfolio review reads the register to choose the loans it looks at, and writes the
 * date of its last review, the score it found and the watch list.
 *
 * <p>
 * The entry is no workflow aggregate: no process runs for a loan in the register. The entity has
 * a name of its own, so the persistence unit of an application holding both workflow modules has
 * no clash.
 * </p>
 */
@Entity(name = "LoanRegisterEntry")
@Table(name = "LOAN_REGISTER_ENTRY")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LoanRegisterEntry {

  /** The number of the loan account, the natural id of the entry. */
  @Id
  private String loanAccountNumber;

  private String loanRequestNumber;

  private String customerNumber;

  private String customerName;

  private BigDecimal amount;

  private int termMonths;

  private LocalDate payoutDate;

  /** The credit score at the time of the loan request. It stays as it was at payout. */
  private int scoreAtPayout;

  /** The day of the last portfolio review. Empty until the loan was reviewed. */
  private LocalDate lastReviewDate;

  /** The score the latest credit check found. It is the score at payout until a review finds another. */
  private int lastKnownScore;

  /** Whether the loan is on the watch list. A loan enters the register off the list. */
  private boolean onWatchList;

}
