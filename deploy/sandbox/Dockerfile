# Abgeschottete Werkzeuge für hochgeladene Dateien: LibreOffice, Poppler, Python. Start nur mit --network none.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer-nogui libreoffice-impress-nogui poppler-utils python3-minimal \
    fonts-dejavu-core fonts-liberation2 fonts-noto-core \
  && rm -rf /var/lib/apt/lists/*
USER 1000:1000
ENV HOME=/tmp LANG=C.UTF-8
WORKDIR /work
