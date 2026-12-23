import type { HeaderFunction } from '@acme/bc-module-kit';
import { names } from '../element-names';

export const header: HeaderFunction = () => [{ entry: 'HeaderButton', element: names.custom('order-taxi') }];
