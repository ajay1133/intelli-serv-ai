FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY prisma ./prisma
COPY src ./src
COPY tsconfig.json ./
COPY docker ./docker

RUN chmod +x ./docker/entrypoint.sh

RUN npx prisma generate
RUN npm run build

EXPOSE 8080

CMD ["sh", "./docker/entrypoint.sh"]
