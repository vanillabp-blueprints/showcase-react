// The visual entry of the invoice page.
import { InvoiceActions, InvoiceBody } from '../components/invoice-page.component';
import { names, PROCESS_WITH_AREAS } from '../element-names';
import { defineAngularElement } from './angular-element';

defineAngularElement(names.workflow(PROCESS_WITH_AREAS, 'body'), InvoiceBody);
defineAngularElement(names.workflow(PROCESS_WITH_AREAS, 'actions'), InvoiceActions);
