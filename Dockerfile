# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY angular.json tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM eclipse-temurin:21-jdk-jammy AS backend
WORKDIR /build/backend
COPY backend/.mvn ./.mvn
COPY backend/mvnw backend/pom.xml ./
RUN chmod +x mvnw
COPY backend/src ./src
COPY --from=frontend /build/dist /build/dist
RUN ./mvnw -B -ntp package -DskipTests
COPY deploy/Healthcheck.java /build/health/Healthcheck.java
RUN javac --release 21 /build/health/Healthcheck.java

FROM eclipse-temurin:21-jre-jammy AS runtime
RUN groupadd --gid 10001 cyberdesk && useradd --uid 10001 --gid cyberdesk --no-create-home cyberdesk
WORKDIR /app
COPY --from=backend --chown=10001:10001 /build/backend/target/cyberdesk-api-1.0.0.jar /app/cyberdesk.jar
COPY --from=backend /build/health/Healthcheck.class /app/health/Healthcheck.class
USER 10001:10001
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=8s --start-period=90s --retries=3 CMD ["java", "-cp", "/app/health", "Healthcheck"]
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/cyberdesk.jar"]
