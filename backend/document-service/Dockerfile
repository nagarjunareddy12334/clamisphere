FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY common-lib/pom.xml common-lib/pom.xml
COPY document-service/pom.xml document-service/pom.xml
COPY common-lib/src common-lib/src
COPY document-service/src document-service/src
RUN mvn -pl document-service -am clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S claimsphere && adduser -S claimsphere -G claimsphere
RUN mkdir -p /var/claimsphere/documents && chown -R claimsphere:claimsphere /var/claimsphere
COPY --from=build /workspace/document-service/target/*.jar app.jar
USER claimsphere
EXPOSE 8087
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8087/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
