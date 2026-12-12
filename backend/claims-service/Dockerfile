FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY common-lib/pom.xml common-lib/pom.xml
COPY claims-service/pom.xml claims-service/pom.xml
COPY common-lib/src common-lib/src
COPY claims-service/src claims-service/src
RUN mvn -pl claims-service -am clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S claimsphere && adduser -S claimsphere -G claimsphere
COPY --from=build /workspace/claims-service/target/*.jar app.jar
USER claimsphere
EXPOSE 8086
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8086/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
