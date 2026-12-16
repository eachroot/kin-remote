FROM golang:1.27.4-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -mod=readonly -trimpath -buildvcs=false \
    -ldflags="-s -w" -o /out/kin-remote ./cmd/kin-remote

FROM scratch
ARG RELAY_REVISION=local
LABEL org.opencontainers.image.title="KinLink" \
      org.opencontainers.image.description="Device relay for KinLink, part of EachRoot" \
      org.opencontainers.image.source="https://github.com/eachroot/kinlink" \
      org.opencontainers.image.revision="$RELAY_REVISION"
COPY --from=build --chmod=0755 /out/kin-remote /kin-remote
USER 65532:65532
EXPOSE 8781
ENTRYPOINT ["/kin-remote"]
