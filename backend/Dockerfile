FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY resources ./resources
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 3000
CMD ["npm", "start"]
