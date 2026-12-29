FROM node:24-alpine AS assets
WORKDIR /build
COPY . site/
RUN mv site/docker . && node docker/prepare-assets.mjs site

FROM ghcr.io/5etools-mirror-3/5etools-2014-img:latest
COPY --from=assets /build/site/ /var/www/localhost/htdocs/
