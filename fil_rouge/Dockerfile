FROM node:24

WORKDIR /app

COPY shared/package*.json ./shared/
COPY shared/ ./shared/
RUN cd shared && npm ci && npm run build

COPY fil_rouge/package*.json ./fil_rouge/
RUN cd fil_rouge && npm ci

COPY fil_rouge/ ./fil_rouge/
WORKDIR /app/fil_rouge

RUN DATABASE_URL=postgresql://postgres:password@localhost:5432/restaurant npx prisma generate
RUN npm run build

EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start:prod"]
