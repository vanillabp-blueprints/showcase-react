package com.acme.bank.loanapproval.overdraft;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * How many overdraft requests the bank took in one year. The next number of an overdraft request
 * is the count plus one, so every number is used once and numbers are read in order.
 */
@Entity(name = "OverdraftCounter")
@Table(name = "OVERDRAFT_COUNTER")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class OverdraftCounter {

  @Id
  @Column(name = "REQUEST_YEAR")
  private int requestYear;

  // The column does not say count: that is a function of SQL.
  @Column(name = "TAKEN")
  private int taken;

}
