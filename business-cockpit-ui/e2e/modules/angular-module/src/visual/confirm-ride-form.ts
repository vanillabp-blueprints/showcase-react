// The visual entry of ConfirmRideForm.
import { ConfirmRideForm } from '../components/confirm-ride-form.component';
import { names, PROCESS, TASK } from '../element-names';
import { defineAngularElement } from './angular-element';

defineAngularElement(names.userTask(PROCESS, TASK, 'page'), ConfirmRideForm);
