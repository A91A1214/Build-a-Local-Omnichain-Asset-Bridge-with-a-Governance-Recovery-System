FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Ensure the data directory exists
RUN mkdir -p /app/relayer_data

CMD ["node", "relayer/index.js"]
