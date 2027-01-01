# Étape 1 : compilation
FROM maven:3.10.2-eclipse-temurin-27 AS build

WORKDIR /app

# Téléchargement des dépendances en cache (relancé seulement si le pom change)
COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B clean package -DskipTests

# Étape 2 : exécution
FROM eclipse-temurin:21-jre

WORKDIR /app

# Exécution avec un utilisateur non-root
RUN groupadd --system spring && useradd --system --gid spring spring

COPY --from=build /app/target/*.jar app.jar

# Commit Git de l'image, renvoyé par GET /api/health (champ "version").
# Le pipeline CD le passe au build ; il vaut "dev" pour un build local.
# Placé après la copie du JAR pour ne pas invalider le cache des étapes précédentes.
ARG ECAMPUS_VERSION=dev
ENV ECAMPUS_VERSION=${ECAMPUS_VERSION}

USER spring

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]
