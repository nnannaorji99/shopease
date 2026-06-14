FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY . .

# Create persistent dirs for db and uploads (mount volumes in production)
RUN mkdir -p /app/db /app/uploads

EXPOSE 4000

ENV PORT=4000

# Seed the database (admin user + sample products) then start the server
CMD ["sh", "-c", "node db/seed.js && node server.js"]
