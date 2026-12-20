package com.acme.bank.loanapproval.model.usertask;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/**
 * What the form of a user task holds: the draft while the task is open, and what the user sent
 * when it was completed. There is one record per kind of user task, with the fields of its form.
 *
 * <p>
 * The names in {@link JsonSubTypes} are stored in the database with every task. Never rename one
 * after tasks were stored, or they can no longer be read. A new field of a record is no problem,
 * because a task stored without it reads it as empty.
 * </p>
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "taskType")
@JsonSubTypes({
    @JsonSubTypes.Type(value = CallCustomerTaskData.class, name = "callCustomer"),
    @JsonSubTypes.Type(value = CheckDocumentTaskData.class, name = "checkDocument"),
    @JsonSubTypes.Type(value = CheckContractTaskData.class, name = "checkContract"),
    @JsonSubTypes.Type(value = RateManuallyTaskData.class, name = "rateCustomerManually"),
    @JsonSubTypes.Type(value = AssessRiskTaskData.class, name = "assessRisk"),
    @JsonSubTypes.Type(value = ApproveLoanTaskData.class, name = "approveLoan")
})
public interface TaskData {
}
