// Every web component of the module with its component, for the dev shell only. No visual entry
// imports this map: each entry defines its own components, so the cockpit loads a part only when
// it needs it. The map is a second list of the same names.
import type { Type } from '@angular/core';
import { ConfirmRideForm } from '../components/confirm-ride-form.component';
import { OrderTaxiButton } from '../components/header-button.component';
import { InvoiceActions, InvoiceBody } from '../components/invoice-page.component';
import { RidePage } from '../components/ride-page.component';
import { SecondOpinion } from '../components/second-opinion.component';
import { names, PROCESS, PROCESS_WITH_AREAS, secondOpinionDialog, TASK } from '../element-names';

export const componentsByName: Record<string, Type<unknown>> = {
  [names.userTask(PROCESS, TASK, 'page')]: ConfirmRideForm,
  [names.workflow(PROCESS, 'page')]: RidePage,
  [names.workflow(PROCESS_WITH_AREAS, 'body')]: InvoiceBody,
  [names.workflow(PROCESS_WITH_AREAS, 'actions')]: InvoiceActions,
  [names.custom('order-taxi')]: OrderTaxiButton,
  [secondOpinionDialog.element]: SecondOpinion,
};
