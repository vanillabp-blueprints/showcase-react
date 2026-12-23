package com.acme.bank.testdriver.loanapproval.config;

import org.springframework.beans.factory.annotation.AnnotatedBeanDefinition;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.context.annotation.AnnotationBeanNameGenerator;
import org.springframework.util.ClassUtils;

/**
 * Names the beans of the driver {@code loan-approval_ProcessDriver}, so the driver of another
 * workflow module with the same class names does not collide with it in one application.
 */
public class ProcessDriverBeanNameGenerator extends AnnotationBeanNameGenerator {

  @Override
  public String generateBeanName(
      final BeanDefinition definition,
      final BeanDefinitionRegistry registry) {

    if (definition instanceof AnnotatedBeanDefinition annotated
        && determineBeanNameFromAnnotation(annotated) != null) {
      return determineBeanNameFromAnnotation(annotated);
    }
    return "loan-approval_" + ClassUtils.getShortName(definition.getBeanClassName());

  }

}
