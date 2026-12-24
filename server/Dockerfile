# Build stage: static binary
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

# Runtime stage: small image, non-root, data volume
FROM alpine:3.24
RUN adduser -D -u 10001 app && mkdir -p /data && chown app /data
COPY --from=build /out/server /usr/local/bin/server
USER app
ENV LIFEOS_ADDR=:8080 LIFEOS_DB_PATH=/data/lifeos.db
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --start-interval=1s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/server"]
