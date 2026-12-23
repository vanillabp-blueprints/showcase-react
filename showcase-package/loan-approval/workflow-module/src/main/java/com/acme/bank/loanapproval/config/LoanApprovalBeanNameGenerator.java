package com.acme.bank.loanapproval.config;

import org.springframework.beans.factory.annotation.AnnotatedBeanDefinition;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.context.annotation.AnnotationBeanNameGenerator;
import org.springframework.util.ClassUtils;

/**
 * Names the beans of this module {@code loan-approval_Service} and so on. Two workflow modules
 * in one application have classes with the same names, and Spring refuses two beans of one name.
 */
public class LoanApprovalBeanNameGenerator extends AnnotationBeanNameGenerator {

  @Override
  public String generateBeanName(
      final BeanDefinition definition,
      final BeanDefinitionRegistry registry) {

    if (definition instanceof AnnotatedBeanDefinition annotated
        && determineBeanNameFromAnnotation(annotated) != null) {
      return determineBeanNameFromAnnotation(annotated);
    }
    return LoanApprovalAutoConfiguration.WORKFLOW_MODULE_ID
        + "_"
        + ClassUtils.getShortName(definition.getBeanClassName());

  }

}
