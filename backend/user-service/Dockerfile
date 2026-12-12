FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml .
COPY common-lib/pom.xml common-lib/pom.xml
COPY user-service/pom.xml user-service/pom.xml
COPY common-lib/src common-lib/src
COPY user-service/src user-service/src
RUN mvn -pl user-service -am clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S claimsphere && adduser -S claimsphere -G claimsphere
COPY --from=build /workspace/user-service/target/*.jar app.jar
USER claimsphere
EXPOSE 8082
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8082/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
