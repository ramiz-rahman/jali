FROM node:24-alpine
RUN apk add --no-cache iproute2 iproute2-tc ethtool openssl
# A self-signed certificate for the names the pane calls; the browser is told to accept it.
RUN mkdir -p /srv && openssl req -x509 -nodes -days 3650 \
    -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
    -keyout /srv/key.pem -out /srv/cert.pem \
    -subj "/CN=speed.cloudflare.com" \
    -addext "subjectAltName=DNS:speed.cloudflare.com,DNS:cloudflare-dns.com,DNS:one.one.one.one"
COPY server.mjs start.sh /srv/
WORKDIR /srv
