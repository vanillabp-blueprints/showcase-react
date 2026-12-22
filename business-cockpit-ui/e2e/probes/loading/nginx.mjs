// The configuration of nginx for the measurement of the loading paths. One server per framework of
// the module and per way of sending: without compression and with gzip. Each one serves the build
// of the blueprint below /wm/loan-approval/, with the headers of the blueprint's nginx image, answers
// the two requests of the forms to the module API with fixed data, and passes every other path to
// the simulator, which passes the user interface on to `vite preview`.

export const frameworks = ['react', 'vue', 'angular'];
export const simulatorPort = 8099;
export const cockpitPort = 5194;

/** The port of the server for a framework, without gzip from 8091, with gzip from 8094. */
export function portOf(framework, withGzip) {
  return 8091 + frameworks.indexOf(framework) + (withGzip ? 3 : 0);
}

// As in the nginx image of the blueprints.
const gzip = `gzip on;
    gzip_comp_level 6;
    gzip_types application/javascript text/javascript application/json;
    gzip_vary on;`;

function server(framework, withGzip) {
  return `
server {
  listen ${portOf(framework, withGzip)};
  location ~ ^/wm/loan-approval/api/loan-requests/([^/]+)/assess-risk/ {
    default_type application/json;
    add_header Cache-Control "no-store";
    return 200 '{"loanRequestId":"$1","amount":25000}';
  }
  location ~ ^/wm/loan-approval/api/loan-requests/([^/]+)/check-documents/ {
    default_type application/json;
    add_header Cache-Control "no-store";
    return 200 '{"loanRequestId":"$1","riskAssessment":"low"}';
  }
  location = /wm/loan-approval/bc-manifest.json {
    ${withGzip ? gzip : 'gzip off;'}
    alias /modules/${framework}/current/bc-manifest.json;
    add_header Cache-Control "no-cache";
  }
  location /wm/loan-approval/ {
    ${withGzip ? gzip : 'gzip off;'}
    alias /modules/${framework}/current/;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
  location / {
    proxy_pass http://127.0.0.1:${simulatorPort};
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_buffering off;
    proxy_read_timeout 1h;
  }
}`;
}

export function nginxConfiguration() {
  return frameworks.flatMap((framework) => [server(framework, false), server(framework, true)]).join('\n') + '\n';
}
