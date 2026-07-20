# PBIRS Audit Dashboard — container build.
#
# Three stages:
#   1. node    — builds the React client (vite outputs into server/wwwroot)
#   2. sdk     — publishes the ASP.NET Core server with the pre-built client
#                (-p:SkipClientBuild=true stops the csproj from re-running npm,
#                which doesn't exist in the .NET SDK image)
#   3. aspnet  — slim runtime image that actually ships
#
# Build & run (from the repo root):
#   docker build -t pbirs-audit-dashboard .
#   docker run -d -p 8080:8080 -v pbirs-audit-data:/app/App_Data pbirs-audit-dashboard
#
# The /app/App_Data volume holds the saved connection (and any uploaded logo) —
# without it, settings are lost when the container is recreated. Alternatively,
# configure the connection via the ReportServerDatabase__Connection environment
# variable (see docker-compose.yml).
#
# NOTE: Linux containers cannot use Windows integrated authentication — use a
# SQL Server login (the read-only login from the README is ideal).

# ── Stage 1: build the React client ────────────────────────────────────────
FROM node:20-alpine AS client-build
WORKDIR /src/client
# Install dependencies first so Docker layer caching skips npm ci when only
# source files change.
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
# vite.config.ts outputs to ../server/wwwroot, i.e. /src/server/wwwroot here.
RUN npm run build

# ── Stage 2: publish the server ─────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS server-build
WORKDIR /src/server
COPY server/ ./
# Bring in the client build from stage 1 so publish picks it up as static content.
COPY --from=client-build /src/server/wwwroot ./wwwroot
RUN dotnet publish -c Release -o /app/publish -p:SkipClientBuild=true

# ── Stage 3: runtime ────────────────────────────────────────────────────────
FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=server-build /app/publish .
# Kestrel listens on 8080 inside the container; map it however you like.
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
# Persist saved settings/logo across container recreations.
VOLUME /app/App_Data
ENTRYPOINT ["dotnet", "PbirsAudit.Server.dll"]
