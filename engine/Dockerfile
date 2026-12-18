# Moteur d'analyse approfondie Cyberalis (Cloudflare Container)
FROM golang:1-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends libpcap-dev && rm -rf /var/lib/apt/lists/*
ENV CGO_ENABLED=1
RUN go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest \
 && go install -v github.com/projectdiscovery/naabu/v2/cmd/naabu@latest

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates libpcap0.8 && rm -rf /var/lib/apt/lists/*
COPY --from=build /go/bin/nuclei /go/bin/naabu /usr/local/bin/
# Modèles nuclei figés au moment du build (pas de mise à jour pendant les analyses)
RUN nuclei -update-templates -silent || nuclei -update-templates
RUN useradd -m scanner && cp -r /root/nuclei-templates /home/scanner/ 2>/dev/null; chown -R scanner /home/scanner
COPY server.py /app/server.py
USER scanner
ENV HOME=/home/scanner
EXPOSE 8080
CMD ["python3", "-u", "/app/server.py"]
