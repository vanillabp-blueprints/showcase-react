package com.acme.bank.loanmaintenance;

import java.util.Comparator;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;

/**
 * Reads a portfolio review for its case page. It changes nothing.
 */
@Service
@Transactional(readOnly = true)
public class PortfolioReviewCaseService {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  /**
   * The portfolio review as the case page shows it.
   *
   * @param reviewNumber The number of the review.
   * @return What the page shows.
   * @throws UnknownPortfolioReviewException If there is no such review.
   */
  public PortfolioReviewView caseOf(
      final String reviewNumber) {

    final var review = reviews
        .findById(reviewNumber)
        .orElseThrow(() -> new UnknownPortfolioReviewException(reviewNumber));
    final var loans = reviewedLoans
        .findByReviewNumber(reviewNumber)
        .stream()
        .sorted(Comparator.comparing(ReviewedLoan::getLoanAccountNumber))
        .map(loan -> new PortfolioReviewView.Loan(
            loan.getLoanAccountNumber(),
            loan.getCustomerName(),
            loan.getOldScore(),
            loan.getNewScore(),
            loan.isAtRisk(),
            loan.getDecision(),
            loan.getDecidedBy()))
        .toList();
    return new PortfolioReviewView(
        review.getReviewNumber(),
        review.getKind(),
        review.getStatus(),
        review.getRequestedBy(),
        review.getReason(),
        review.getStartedAt(),
        review.getFinishedAt(),
        loans);

  }

}
