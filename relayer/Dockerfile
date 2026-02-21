FROM node:20-alpine

# Install netcat for healthchecks
RUN apk add --no-cache netcat-openbsd

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Ensure the data directory exists
RUN mkdir -p /app/relayer_data

CMD ["node", "relayer/index.js"]
