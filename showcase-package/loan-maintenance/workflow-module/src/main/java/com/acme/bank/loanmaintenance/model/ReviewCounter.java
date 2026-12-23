package com.acme.bank.loanmaintenance.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * How many portfolio reviews the bank started in one year. The next number of a review is the
 * count plus one, so every number is used once and numbers are read in order.
 */
@Entity(name = "ReviewCounter")
@Table(name = "REVIEW_COUNTER")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ReviewCounter {

  @Id
  @Column(name = "REVIEW_YEAR")
  private int reviewYear;

  // The column does not say count: that is a function of SQL.
  @Column(name = "TAKEN")
  private int taken;

}
