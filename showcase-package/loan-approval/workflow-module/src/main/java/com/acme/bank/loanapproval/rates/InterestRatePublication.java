package com.acme.bank.loanapproval.rates;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.acme.bank.loanapproval.model.RiskClass;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * What treasury published: one rate per risk class and band of terms. It is application data and
 * belongs to no loan request, because a signal carries nothing. A loan request which goes on at a
 * publication reads the latest one.
 */
@Entity(name = "InterestRatePublication")
@Table(name = "INTEREST_RATE_PUBLICATION")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InterestRatePublication {

  /** The order in which the bank took the publications. The latest has the highest. */
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long sequence;

  /** The id treasury gave the publication. Treasury may send it again, and the bank takes it once. */
  @Column(unique = true, nullable = false)
  private String publicationId;

  private OffsetDateTime publishedAt;

  private LocalDate validOn;

  private OffsetDateTime receivedAt;

  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "INTEREST_RATE", joinColumns = @JoinColumn(name = "PUBLICATION_SEQUENCE"))
  private List<InterestRate> rates = new ArrayList<>();

  /**
   * The rate for a loan.
   *
   * @param riskClass  The risk class of the loan.
   * @param termMonths The term of the loan in months.
   * @return The yearly rate in percent, or nothing if the publication has no band for the loan.
   */
  public Optional<BigDecimal> rateFor(
      final RiskClass riskClass,
      final int termMonths) {

    return rates
        .stream()
        .filter(rate -> rate.isFor(riskClass, termMonths))
        .map(InterestRate::ratePercent)
        .findFirst();

  }

}
