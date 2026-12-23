package com.acme.bank.loanapproval.rates;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InterestRatePublications extends JpaRepository<InterestRatePublication, Long> {

  /**
   * The publication the bank took last.
   *
   * @return The publication, or nothing before treasury published for the first time.
   */
  Optional<InterestRatePublication> findFirstByOrderBySequenceDesc();

  /**
   * A publication by the id treasury gave it.
   *
   * @param publicationId The id of the publication.
   * @return The publication, or nothing if the bank never took it.
   */
  Optional<InterestRatePublication> findByPublicationId(
      String publicationId);

}
