# The image of the user interface. The cockpit backend passes every path it does not answer itself
# to it (Q-HOSTING "behind"), so the nginx only serves files and forwards nothing.
#
# Build it in the UI repository after "npm run build":
#   docker build -t acme/business-cockpit-ui:<version> -f nginx/Dockerfile .
#
# The stable line of nginx. Renovate raises the version.
FROM nginx:1.30.9-alpine

# The image writes each file of /etc/nginx/templates/ into /etc/nginx/conf.d/ at its start.
COPY nginx/default.conf /etc/nginx/templates/default.conf.template
COPY packages/ui/dist/ /usr/share/nginx/html/
