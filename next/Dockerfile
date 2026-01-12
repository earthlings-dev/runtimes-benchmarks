FROM node:24.11.0-slim

ARG COMMIT_HASH
ARG BUILD_TIME

WORKDIR /app

# Install dependencies and runtimes (Bun and Deno)
# Bun v1.3.5: https://github.com/oven-sh/bun/releases/tag/bun-v1.3.5
# Deno v2.6.4: https://github.com/denoland/deno/releases/tag/v2.6.4
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl unzip ca-certificates \
    && curl -fsSL https://bun.sh/install | bash -s "bun-v1.3.5" \
    && curl -fsSL https://deno.land/install.sh | sh -s v2.6.4 \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Add Bun and Deno to PATH
ENV PATH="/root/.bun/bin:/root/.deno/bin:$PATH"

COPY . ./

ENV NEXT_TELEMETRY_DISABLED=1

RUN npm install npm -g

RUN npm install && npm cache clean --force
RUN chmod +x entrypoint.sh

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV PLT_SERVER_LOGGER_LEVEL=info
ENV PLT_MANAGEMENT_API=false

RUN npm run build

ENTRYPOINT ["./entrypoint.sh"]

LABEL org.opencontainers.image.authors="Platformatic"
LABEL org.opencontainers.image.created="$BUILD_TIME"
LABEL org.opencontainers.image.revision="$COMMIT_HASH"
LABEL org.opencontainers.image.licenses="Apache-2.0"
LABEL org.opencontainers.image.source="https://github.com/platformatic/node-vs-bun"
LABEL org.opencontainers.image.title="next"
LABEL org.opencontainers.image.description="Next.js benchmark app supporting Node.js, Bun, Deno, and Watt"
