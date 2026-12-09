FROM node:24-alpine

WORKDIR /app

# Bağımlılık ve proje tanımlarını kopyala
COPY package*.json ./

# Bağımlılıkları yükle
RUN npm ci --omit=dev

# Tüm proje dosyalarını kopyala
COPY . .

# Konteyner çalışma portu
EXPOSE 8080

# Node.js sunucusunu başlat
CMD ["node", "server.js"]
