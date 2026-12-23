package com.acme.bank.loanapproval.contract;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.acme.bank.loanapproval.model.Aggregate;

/**
 * The contract as a PDF of one page with the data of the loan. The layout is simple on purpose:
 * the requirement asks for no more than the loan data on a page. The file is written by hand, as
 * a PDF 1.4 with the standard font Helvetica, so no library is needed and the text stays readable
 * in the bytes.
 */
public final class ContractPdf {

  private static final int TOP = 790;

  private static final int LINE_HEIGHT = 18;

  private ContractPdf() {
  }

  /**
   * Makes the contract of a loan request which has its offer.
   *
   * @param loanRequest The loan request, with the interest rate and the monthly instalment.
   * @return The bytes of the PDF.
   */
  public static byte[] of(
      final Aggregate loanRequest) {

    final var lines = new ArrayList<String>();
    lines.add("Loan contract " + loanRequest.getLoanRequestNumber());
    lines.add("");
    lines.add("Borrower: " + loanRequest.customerName() + " (" + loanRequest.getCustomerNumber() + ")");
    lines.add("Address: "
        + loanRequest.getCustomerStreet()
        + ", "
        + loanRequest.getCustomerPostalCode()
        + " "
        + loanRequest.getCustomerCity()
        + ", "
        + loanRequest.getCustomerCountry());
    lines.add("Date of birth: " + loanRequest.getCustomerDateOfBirth());
    lines.add("");
    lines.add("Loan amount: " + money(loanRequest.getAmount()) + " EUR");
    lines.add("Term: " + loanRequest.getTermMonths() + " months");
    lines.add("Purpose: " + loanRequest.getPurpose());
    lines.add("Interest rate: " + percent(loanRequest.getInterestRatePercent()) + " % per year");
    lines.add("Monthly instalment: " + money(loanRequest.getMonthlyInstalment()) + " EUR");
    lines.add("Paid out to: " + loanRequest.getCustomerCurrentAccount());
    lines.add("");
    lines.add("Signed in the name of the borrower by e-signature.");
    return write(lines);

  }

  private static String money(
      final java.math.BigDecimal value) {

    return value == null
        ? "-"
        : new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.ENGLISH)).format(value);

  }

  private static String percent(
      final java.math.BigDecimal value) {

    return value == null
        ? "-"
        : new DecimalFormat("0.00", DecimalFormatSymbols.getInstance(Locale.ENGLISH)).format(value);

  }

  private static byte[] write(
      final List<String> lines) {

    final var content = new StringBuilder("BT /F1 12 Tf ")
        .append(LINE_HEIGHT)
        .append(" TL 56 ")
        .append(TOP)
        .append(" Td\n");
    for (final var line : lines) {
      content
          .append('(')
          .append(escaped(line))
          .append(") Tj T*\n");
    }
    content.append("ET");
    final var stream = content.toString();

    final var objects = List.of(
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        "<< /Length " + stream.getBytes(StandardCharsets.ISO_8859_1).length + " >>\nstream\n" + stream + "\nendstream");

    final var out = new ByteArrayOutputStream();
    final var offsets = new ArrayList<Integer>();
    out.writeBytes("%PDF-1.4\n".getBytes(StandardCharsets.ISO_8859_1));
    for (var index = 0; index < objects.size(); index++) {
      offsets.add(out.size());
      out.writeBytes(((index + 1) + " 0 obj\n" + objects.get(index) + "\nendobj\n").getBytes(StandardCharsets.ISO_8859_1));
    }
    final var xref = out.size();
    final var table = new StringBuilder("xref\n0 ")
        .append(objects.size() + 1)
        .append("\n0000000000 65535 f \n");
    for (final var offset : offsets) {
      table.append(String.format("%010d 00000 n %n", offset).replace("\r", ""));
    }
    table
        .append("trailer\n<< /Size ")
        .append(objects.size() + 1)
        .append(" /Root 1 0 R >>\nstartxref\n")
        .append(xref)
        .append("\n%%EOF\n");
    out.writeBytes(table
        .toString()
        .getBytes(StandardCharsets.ISO_8859_1));
    return out.toByteArray();

  }

  /** Brackets and backslashes end a PDF string, and what the font cannot show becomes a question mark. */
  private static String escaped(
      final String text) {

    final var result = new StringBuilder();
    for (final char character : text.toCharArray()) {
      if ((character == '(') || (character == ')') || (character == '\\')) {
        result.append('\\');
      }
      result.append(character <= 0xFF
          ? character
          : '?');
    }
    return result.toString();

  }

}
