# Plane MAWESI — web. Imagen OFICIAL de Plane (Caddy + config) con el cliente compilado con el overlay ext/.
# Contexto de build: apps/web/build/client del checkout armado con scripts/assemble-web.sh.
ARG UPSTREAM_VERSION=v1.5.3
FROM makeplane/plane-frontend:${UPSTREAM_VERSION}
RUN rm -rf /usr/share/caddy/html/*
COPY . /usr/share/caddy/html/
# Reglas propias de Caddy (portadas). Se incluyen dentro del sitio de Plane; falla si su Caddyfile cambió.
RUN mkdir -p /etc/caddy/mawesi && mv /usr/share/caddy/html/mawesi-caddy/*.caddy /etc/caddy/mawesi/ && rmdir /usr/share/caddy/html/mawesi-caddy \
 && [ "$(grep -c 'root \* /usr/share/caddy/html' /etc/caddy/Caddyfile)" = "1" ] \
 && sed -i 's|root \* /usr/share/caddy/html|&\n\timport /etc/caddy/mawesi/*.caddy|' /etc/caddy/Caddyfile \
 && caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
