// The page of a rental case, one Vue component per area.
import { h } from 'vue';

const section = (testId) => ({ workflow, area }) => h('section', { 'data-testid': testId, 'data-area': area }, workflow?.title?.en);

export const RentalBody = section('case-page');
export const RentalInformation = section('information');
export const RentalActions = section('actions');
export const RentalPageAll = section('case-page-all');
