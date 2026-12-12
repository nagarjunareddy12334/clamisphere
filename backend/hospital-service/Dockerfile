FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY common-lib/pom.xml common-lib/pom.xml
COPY hospital-service/pom.xml hospital-service/pom.xml
COPY common-lib/src common-lib/src
COPY hospital-service/src hospital-service/src
RUN mvn -pl hospital-service -am clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S claimsphere && adduser -S claimsphere -G claimsphere
COPY --from=build /workspace/hospital-service/target/*.jar app.jar
USER claimsphere
EXPOSE 8084
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8084/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
