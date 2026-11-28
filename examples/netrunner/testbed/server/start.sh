#!/bin/sh
# The server's routes, then its second address (the HTTP/2 hosts, server.mjs), then the server.
set -e
dev=$(ip -o -4 route show 10.231.2.0/24 | awk '{print $3}')
ip addr add 10.231.2.11/24 dev "$dev" 2>/dev/null || true
# The ndt service shares this network and serves M-Lab's tests on .12.
ip addr add 10.231.2.12/24 dev "$dev" 2>/dev/null || true
ip route replace 10.231.1.0/24 via 10.231.2.2
exec node /srv/server.mjs
