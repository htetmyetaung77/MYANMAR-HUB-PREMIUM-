FROM node:24-alpine
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
COPY scripts ./scripts
RUN mkdir -p data/uploads
ENV PORT=3000 DATABASE_PATH=/app/data/app.db
EXPOSE 3000
CMD ["node", "server.js"]
