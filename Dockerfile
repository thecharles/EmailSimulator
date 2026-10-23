# Email Simulator container image (deployed to DigitalOcean App Platform as simulator-email.colbek.app).
#
#   docker build -t email-simulator .
#   docker run --rm -p 8080:8080 email-simulator      → http://localhost:8080
#
# Data is in-memory: every restart or deploy starts empty.

ARG DOTNET_VERSION=10.0

# ---- css: compile TailwindCSS ------------------------------------------------------------
FROM node:22-alpine AS css
WORKDIR /src
COPY src/EmailSimulator/package.json src/EmailSimulator/package-lock.json ./
RUN npm ci
COPY src/EmailSimulator/ ./
RUN npm run css:build

# ---- build -------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:${DOTNET_VERSION} AS build
WORKDIR /src
COPY src/EmailSimulator/EmailSimulator.csproj EmailSimulator/
RUN dotnet restore EmailSimulator/EmailSimulator.csproj

COPY src/EmailSimulator/ EmailSimulator/
COPY --from=css /src/wwwroot/css/output.css EmailSimulator/wwwroot/css/output.css
RUN dotnet publish EmailSimulator/EmailSimulator.csproj \
      --configuration Release \
      --no-restore \
      --output /app/publish \
      /p:UseAppHost=false

# ---- runtime -----------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:${DOTNET_VERSION} AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_RUNNING_IN_CONTAINER=true

COPY --from=build /app/publish .

USER $APP_UID
EXPOSE 8080

ENTRYPOINT ["dotnet", "EmailSimulator.dll"]
