# Build
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Die Engine liegt fertig gebaut in src/engine/wasm.
RUN npm run build

# Auslieferung: nginx für das Spiel, daneben der KI-Berater (Node, ohne Abhängigkeiten)
FROM nginx:stable-alpine
COPY --from=node:24-alpine /usr/local/bin/node /usr/local/bin/node
RUN apk add --no-cache libstdc++
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# "type": "module" kommt aus der package.json
COPY package.json /app/package.json
COPY server/ /app/server/
COPY src/game/adviceFields.js src/game/texts.js /app/src/game/
COPY start.sh /start.sh
RUN chmod +x /start.sh
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO /dev/null http://127.0.0.1/health || exit 1
CMD ["/start.sh"]
