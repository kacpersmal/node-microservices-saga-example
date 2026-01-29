FROM node:20-alpine

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY shared ./shared
COPY services/payment ./services/payment

# Install dependencies
RUN npm install

# Build shared package
WORKDIR /app/shared
RUN npm run build

# Build payment service
WORKDIR /app/services/payment
RUN npm run build

EXPOSE 3002

CMD ["npm", "start"]
