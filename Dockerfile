FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# Prebuilt textures come from a private bucket (tools/textures/pack.mjs); without it the build encodes them.
ARG ZB_TEXPACK_BUCKET=""
RUN ZB_TEXPACK_BUCKET=$ZB_TEXPACK_BUCKET npm run build

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
