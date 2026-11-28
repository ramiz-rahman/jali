# M-Lab's own ndt7 server, for checking the pane's M-Lab comparison without publishing anything: a lab server answers
# the comparison's tests here, and M-Lab's never sees them.
FROM alpine:3.22 AS cert
RUN apk add --no-cache openssl && openssl req -x509 -nodes -days 3650 \
    -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 \
    -keyout /key.pem -out /cert.pem \
    -subj "/CN=ndt-lab.measurement-lab.org" \
    -addext "subjectAltName=DNS:ndt-lab.measurement-lab.org"

FROM measurementlab/ndt-server:latest
COPY --from=cert /cert.pem /key.pem /certs/
