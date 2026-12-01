FROM node:24

WORKDIR /app

COPY shared/package*.json ./shared/
COPY shared/ ./shared/
RUN cd shared && npm ci && npm run build

COPY fil-rouge-front/package*.json ./
RUN npm ci

COPY fil-rouge-front/ ./
RUN npm run build

ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
