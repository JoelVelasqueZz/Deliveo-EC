# Tres imágenes en un solo archivo: "servicio" (los cinco servicios), "preparar" (crea las bases y ejecuta los guiones) y "web".
# No se usan a mano: las construye y las une compose.yaml.

# ---------- Un servicio. SERVICIO dice cuál ----------
FROM node:22-alpine AS servicio
ARG SERVICIO
WORKDIR /app
COPY backend/${SERVICIO}/package.json backend/${SERVICIO}/package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit
COPY backend/${SERVICIO}/src ./src
RUN mkdir /datos && chown node:node /datos
USER node
# Dentro de Docker hay que escuchar en la red de los contenedores. A este equipo solo se abre la web.
ENV HOST=0.0.0.0 TRUST_PROXY=uniquelocal
CMD ["node", "--env-file=/claves/.env", "src/index.js"]

# ---------- Crea las claves, las bases y los restaurantes. También ejecuta los guiones de base-de-datos/ ----------
FROM node:22-alpine AS preparar
WORKDIR /app
COPY backend/ms1-autenticacion/package.json backend/ms1-autenticacion/package-lock.json backend/ms1-autenticacion/
RUN npm ci --omit=dev --no-fund --no-audit --prefix backend/ms1-autenticacion
COPY backend backend
COPY base-de-datos base-de-datos
COPY docker/preparar.js docker/guion.js docker/
CMD ["node", "docker/preparar.js"]

# ---------- La web ----------
FROM node:22-alpine AS compilar
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend ./
# La web y la API salen por la misma dirección: nginx reparte
ENV VITE_API_URL=/api
RUN npm run build

FROM nginx:1.29-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=compilar /app/dist /usr/share/nginx/html
