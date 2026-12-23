package com.acme.bank.loanapproval.creditcheck;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * How many credit checks the bank started in one year. The next number of a credit check is the
 * count plus one, so every number is used once and numbers are read in order.
 */
@Entity(name = "CreditCheckCounter")
@Table(name = "CREDIT_CHECK_COUNTER")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreditCheckCounter {

  @Id
  @Column(name = "CHECK_YEAR")
  private int checkYear;

  // The column does not say count: that is a function of SQL.
  @Column(name = "TAKEN")
  private int taken;

}
