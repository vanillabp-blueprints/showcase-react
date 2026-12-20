package com.acme.bank.testdriver.loanmaintenance;

import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;

import com.acme.bank.testdriver.loanmaintenance.api.ProcessDriverApi;
import com.acme.bank.testdriver.loanmaintenance.api.model.Reached;

/**
 * The process driver over HTTP, for the dev shell and the tests of a user interface. It exists
 * only where this module is on the classpath and {@code process-driver.enabled} is {@code true}.
 */
@RestController
public class ProcessDriverController implements ProcessDriverApi {

  @Autowired
  private ProcessDriver driver;

  /** The request being answered. Spring injects a proxy which reaches the current one. */
  @Autowired
  private HttpServletRequest request;

  @Override
  public List<String> states() {

    return Arrays
        .stream(ProcessState.values())
        .map(ProcessState::name)
        .toList();

  }

  @Override
  public Reached advanceTo(
      final String state) {

    final var scenario = driver.advanceTo(ProcessState.valueOf(state), request.getHeader(HttpHeaders.COOKIE));
    return new Reached(scenario.getState().name(), scenario.getCaseId(), scenario.getUserTaskId());

  }

  @ExceptionHandler(IllegalArgumentException.class)
  public ResponseEntity<String> unknownState(
      final IllegalArgumentException e) {

    return ResponseEntity
        .status(HttpStatus.BAD_REQUEST)
        .contentType(MediaType.TEXT_PLAIN)
        .body(e.getMessage() + ". Known states: " + states());

  }

  @ExceptionHandler(ProcessStateNotReachedException.class)
  public ResponseEntity<String> notReached(
      final ProcessStateNotReachedException e) {

    return ResponseEntity
        .status(HttpStatus.INTERNAL_SERVER_ERROR)
        .contentType(MediaType.TEXT_PLAIN)
        .body(e.getMessage());

  }

}
