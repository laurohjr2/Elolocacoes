FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --omit=dev --no-audit && mkdir data && chown node data
COPY --chown=node:node public public
COPY --chown=node:node server.js import.mjs .
USER node
CMD ["node","server.js"]
