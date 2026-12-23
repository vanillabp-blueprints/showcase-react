package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.rates.InterestRatePublication;
import com.acme.bank.loanapproval.rates.InterestRatePublications;
import com.acme.bank.loanapproval.rates.PublicationRefusedException;
import com.acme.bank.loanapproval.rates.PublicationRules;

import lombok.extern.slf4j.Slf4j;

/**
 * Takes the publications of treasury and keeps them. Every loan request which waits for the
 * rates goes on when a publication arrives.
 *
 * <p>
 * The signal carries no data and is not kept. So the publication is stored first, and the signal
 * is sent after that. A loan request which goes on reads the publication from the database.
 * </p>
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class InterestRateService {

  @Autowired
  private InterestRatePublications publications;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * Treasury published the rates of the day. A publication the bank knows is ignored, because
   * treasury sends it again after a timeout.
   *
   * @param publication What treasury published.
   * @throws PublicationRefusedException If the rates do not cover every risk class and term. Nothing is kept.
   */
  public void publish(
      final InterestRatePublication publication) {

    if (publications
        .findByPublicationId(publication.getPublicationId())
        .isPresent()) {
      log.info("The publication '{}' of the interest rates is known and ignored", publication.getPublicationId());
      return;
    }
    PublicationRules
        .problemOf(publication.getRates())
        .ifPresent(problem -> {
          throw new PublicationRefusedException(problem);
        });

    publication.setReceivedAt(OffsetDateTime.now(clock));
    publications.saveAndFlush(publication);
    log.info("Treasury published the interest rates '{}'. Every loan request which waits for them goes on.",
        publication.getPublicationId());
    workflow.interestRatesPublished();

  }

  /**
   * The publication a loan request goes on with.
   *
   * @return The latest publication, or nothing if treasury never published.
   */
  @Transactional(readOnly = true)
  public Optional<InterestRatePublication> latest() {

    return publications.findFirstByOrderBySequenceDesc();

  }

}
