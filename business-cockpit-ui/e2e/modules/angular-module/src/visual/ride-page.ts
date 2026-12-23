// The visual entry of RidePage.
import { RidePage } from '../components/ride-page.component';
import { names, PROCESS } from '../element-names';
import { defineAngularElement } from './angular-element';

defineAngularElement(names.workflow(PROCESS, 'page'), RidePage);
