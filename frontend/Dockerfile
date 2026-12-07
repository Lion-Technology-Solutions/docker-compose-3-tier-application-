# Frontend tier: Nginx web server
FROM nginx:1.27-alpine

# Replace the default site with ours.
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/liontech.conf

# The web app: plain HTML, CSS and JavaScript.
COPY public/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1/nginx-health || exit 1
