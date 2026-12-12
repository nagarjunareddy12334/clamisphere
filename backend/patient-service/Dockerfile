FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY common-lib/pom.xml common-lib/pom.xml
COPY patient-service/pom.xml patient-service/pom.xml
COPY common-lib/src common-lib/src
COPY patient-service/src patient-service/src
RUN mvn -pl patient-service -am clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S claimsphere && adduser -S claimsphere -G claimsphere
COPY --from=build /workspace/patient-service/target/*.jar app.jar
USER claimsphere
EXPOSE 8083
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8083/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
