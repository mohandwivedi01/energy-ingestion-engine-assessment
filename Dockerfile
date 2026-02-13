# Use Node.js official image  
FROM node:22-alpine

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json ./

RUN pnpm install

COPY . .

CMD ["sh", "-c", "pnpm prisma generate && pnpm prisma migrate dev --name init && pnpm run seed && pnpm run start:dev"]
# pnpm prisma migrate reset --force