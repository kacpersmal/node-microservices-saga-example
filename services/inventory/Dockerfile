FROM node:20-alpine

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY shared ./shared
COPY services/inventory ./services/inventory

# Install dependencies
RUN npm install

# Build shared package
WORKDIR /app/shared
RUN npm run build

# Build inventory service
WORKDIR /app/services/inventory
RUN npm run build

EXPOSE 3001

CMD ["npm", "start"]
