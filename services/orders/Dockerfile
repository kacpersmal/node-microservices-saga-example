FROM node:20-alpine

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY shared ./shared
COPY services/orders ./services/orders

# Install dependencies
RUN npm install

# Build shared package
WORKDIR /app/shared
RUN npm run build

# Build orders service
WORKDIR /app/services/orders
RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
