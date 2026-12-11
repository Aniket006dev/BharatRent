FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY ["BharatRent.csproj", "./"]
RUN dotnet restore "BharatRent.csproj"

COPY . .
RUN dotnet publish "BharatRent.csproj" \
    --configuration Release \
    --output /app/publish \
    --no-restore \
    /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID

COPY --from=build /app/publish .

CMD ["sh", "-c", "exec dotnet BharatRent.dll --urls http://0.0.0.0:${PORT:-8080}"]
