package com.acme.bank.loanapproval.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * How many loan requests the bank took in one year. The next number of a loan request is the
 * count plus one, so every number is used once and numbers are read in order.
 */
@Entity(name = "LoanRequestCounter")
@Table(name = "LOAN_REQUEST_COUNTER")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class LoanRequestCounter {

  @Id
  @Column(name = "REQUEST_YEAR")
  private int requestYear;

  // The column does not say count: that is a function of SQL.
  @Column(name = "TAKEN")
  private int taken;

}
