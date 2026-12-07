# Backend tier: Node.js API
FROM node:20-alpine

WORKDIR /app

# Install dependencies first so Docker can cache this layer between builds.
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

# Copy the application code.
COPY src ./src

ENV NODE_ENV=production \
    PORT=5000

# Run as the unprivileged "node" user that comes with the image.
USER node

EXPOSE 5000

HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://localhost:5000/api/health || exit 1

CMD ["node", "src/server.js"]
