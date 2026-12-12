FROM node:22-alpine
WORKDIR /app
COPY package.json server.js listings.js db.js ./
COPY public ./public
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/gatherly.db
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 3000
USER node
CMD ["node", "--no-warnings", "server.js"]
