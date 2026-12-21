// The dev shell for workflow modules in Vue. A module hands over its data entries, its components
// by name and its style as the property `options` of `DevShellApp`, and installs `devShellVuetify`
// on the application.
import '@acme/bc-theme/tokens.css';
import '@acme/bc-theme/rows.css';
import 'vuetify/styles';
export { DevShellApp, type VueDevShellOptions } from './DevShellApp';
export { devShellVuetify } from './vuetify';
