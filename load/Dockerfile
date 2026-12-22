FROM node:22-bookworm-slim
WORKDIR /load
COPY run.ts ./
USER node
ENTRYPOINT ["node", "--experimental-strip-types", "/load/run.ts"]
