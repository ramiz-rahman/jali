FROM mcr.microsoft.com/playwright:v1.65.1-noble
RUN apt-get update \
    && apt-get install -y --no-install-recommends iproute2 ethtool \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /lab
RUN npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.65.1
COPY measure.mjs /lab/measure.mjs
