# RG Vid Pro Director — sedia untuk Coolify (port 3000, volume /data)
FROM node:20-alpine AS build
WORKDIR /app
COPY . .
RUN npm install --no-audit --no-fund && mkdir -p public && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/data MEDIA_DIR=/data/videos
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN apk add --no-cache ffmpeg && mkdir -p /data/videos && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
