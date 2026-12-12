# BharatRent

BharatRent is a rental platform for India. Landlords can publish and manage properties, and tenants can search listings and request stays.

## Project structure

```text
BharatRent/
├── backend/
│   ├── Controllers/         # HTTP endpoints
│   ├── Models/
│   │   ├── Entities/        # EF Core entities
│   │   └── DTOs/            # API request and response shapes
│   ├── Data/                # EF Core database context and MySQL mappings
│   ├── Services/            # Authentication, property, and booking logic
│   ├── Middleware/          # API error responses
│   ├── Properties/
│   ├── wwwroot/uploads/     # Legacy local images, if any
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── Program.cs
│   ├── appsettings.json
│   └── BharatRent.csproj    # The single ASP.NET Core Web API project (.NET 8)
├── frontend/                # Angular single-page application
├── .gitignore
└── README.md
```

## Requirements

- .NET 8 SDK
- Node.js 20.19+, 22.12+, or 24+, and npm
- MySQL 8 or a compatible MySQL database
- A Cloudinary account for property/profile photos and private booking documents

## Configure the database and JWT

Keep connection strings and signing keys out of source control. For local development, create a MySQL database named `bharatrent` on `localhost`, then store its connection string and the JWT key in user secrets:

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost;Port=3306;Database=bharatrent;User ID=<local-user>;Password=<local-password>" --project backend\BharatRent.csproj
dotnet user-secrets set "Jwt:Key" "<a private random key of at least 32 bytes>" --project backend\BharatRent.csproj
```

Configure Cloudinary in user secrets so new property photos are uploaded securely by the backend and served from Cloudinary's CDN:

```powershell
dotnet user-secrets set "Cloudinary:CloudName" "<cloud-name>" --project backend\BharatRent.csproj
dotnet user-secrets set "Cloudinary:ApiKey" "<api-key>" --project backend\BharatRent.csproj
dotnet user-secrets set "Cloudinary:ApiSecret" "<api-secret>" --project backend\BharatRent.csproj
```

The Cloudinary folder defaults to `bharatrent/properties`. Profile photos go to `bharatrent/profiles`; booking documents are uploaded as authenticated/private assets and are not emailed. Keep the Cloudinary API secret out of source control. Configure Gmail API OAuth credentials in user secrets to send verification, password-reset, booking, and priority-request emails. The refresh token must have the `https://www.googleapis.com/auth/gmail.send` scope:

```powershell
dotnet user-secrets set "Google:ClientId" "<oauth-client-id>" --project backend\BharatRent.csproj
dotnet user-secrets set "Google:ClientSecret" "<oauth-client-secret>" --project backend\BharatRent.csproj
dotnet user-secrets set "Google:RefreshToken" "<gmail-refresh-token>" --project backend\BharatRent.csproj
dotnet user-secrets set "Google:SenderEmail" "<verified-gmail-sender>" --project backend\BharatRent.csproj
dotnet user-secrets set "Email:FromName" "BharatRent" --project backend\BharatRent.csproj
dotnet user-secrets set "Email:FrontendUrl" "http://localhost:4200" --project backend\BharatRent.csproj
```

For Railway production, set `ConnectionStrings__DefaultConnection` as a Railway service variable to a MySQL connection string using the database's **public host and port**, for example `Server=<public-host>;Port=<public-port>;Database=<database>;User ID=<user>;Password=<password>;SslMode=Required`. Also set `Jwt__Key` to a private random key of at least 32 bytes, `ASPNETCORE_ENVIRONMENT` to `Production`, and `AllowedOrigins__0` to the deployed frontend origin. Do not commit these values or put production credentials in `appsettings.json`.

For Railway, configure `Cloudinary__CloudName`, `Cloudinary__ApiKey`, and `Cloudinary__ApiSecret` in the backend service's environment settings. Also configure `Google__ClientId`, `Google__ClientSecret`, `Google__RefreshToken`, `Google__SenderEmail`, `Email__FromName`, and `Email__FrontendUrl` (the deployed frontend URL). Keep Cloudinary and Gmail OAuth credentials out of source control. Email delivery failures are logged and do not undo saved account, booking, or priority-request changes.

If any database or signing-key credentials were previously committed, rotate them with their providers; removing values from the current configuration file does not remove them from Git history.

## Containerize and deploy the backend to Render

The Docker image contains only the ASP.NET Core backend. Angular remains a separate Vercel deployment, and MySQL remains on Railway. The Docker build excludes all `appsettings*.json` and local environment/secret files; provide configuration as environment variables instead.

Configure these variables in the Render service:

| Render variable | Value |
| --- | --- |
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `ConnectionStrings__DefaultConnection` | Railway MySQL connection string using its reachable public host and port, with `SslMode=Required` |
| `Jwt__Key` | Private random signing key at least 32 bytes long |
| `Jwt__Issuer` | `BharatRent` |
| `Jwt__Audience` | `BharatRent` |
| `AllowedOrigins__0` | Exact deployed Vercel origin, such as `https://your-project.vercel.app` (no trailing slash) |
| `Cloudinary__CloudName`, `Cloudinary__ApiKey`, `Cloudinary__ApiSecret` | Cloudinary credentials |
| `Google__ClientId`, `Google__ClientSecret`, `Google__RefreshToken`, `Google__SenderEmail` | Gmail API OAuth credentials |
| `Email__FrontendUrl` | Deployed Vercel frontend URL |
| `Email__FromName` | Email sender display name |

Set additional allowed frontend origins using `AllowedOrigins__1`, `AllowedOrigins__2`, and so on. Render supplies `PORT` at runtime; the container binds to `0.0.0.0` on that port (or port 8080 when running locally). Do not set the database host to `localhost`. The API creates/updates tables at startup, so the Railway database user must have the needed schema permissions.

For a local container run, create an uncommitted `backend\.env.docker` with the same variables, using `AllowedOrigins__0=http://localhost:4200`. From the repository root, build and run:

```powershell
Set-Location backend
docker build --tag bharatrent-api .
docker run --rm --name bharatrent-api --publish 8080:8080 --env-file .env.docker --env PORT=8080 bharatrent-api
```

In another terminal, check the public property-search endpoint (with a reachable configured database):

```powershell
curl.exe --fail http://localhost:8080/api/properties
```

In Render, choose Docker as the runtime and set the service's **Root Directory** to `backend`; Render will use `backend\Dockerfile` and the backend directory as the build context. Leave `PORT` to Render's runtime configuration.

The API creates tables and indexes on first start. It adds profile-photo, view-alert, listing-view, and booking-consent/duration columns to existing tables, and creates search-preference, priority-request, and private-document tables without deleting existing data. Existing accounts are treated as verified. This is a targeted schema update, not a general migration system.

## Run locally

Start the API:

```powershell
dotnet run --project backend\BharatRent.csproj
```

In another terminal, install frontend dependencies and start Angular:

```powershell
Set-Location frontend
npm ci
npm start
```

Open `http://localhost:4200`. Angular forwards `/api` requests to the API at `http://localhost:5144`. New property photos upload to Cloudinary; existing local image paths remain supported.

## Features

- Register with a verified email address, log in with a hashed password and JWT, and reset forgotten passwords using expiring, single-use email links.
- Validate email addresses and require passwords of at least 10 characters with uppercase, lowercase, a number, and a symbol.
- Choose Tenant, Landlord, or both roles for one account.
- Search active property listings by city, property type, monthly rent range, and requested features.
- Landlords can create, edit, and remove their own listings and upload JPG, PNG, or WebP photos (up to 5 MB) to Cloudinary.
- Tenants can save their city, property type, monthly budget, and needs; only aggregate matches from preferences active in the last 30 days are shown to landlords.
- Property detail views increment listing view counts. Landlords can subscribe to email alerts at each 50-view milestone.
- After a listing has been live for at least 14 days without a confirmed booking, landlord insights can suggest checking demand, rent against at least three comparable local BharatRent listings, or listing details. These suggestions use only BharatRent data, not external market data.
- Tenants can request rentals for 1, 3, 6, 12, 24, 36, or 60 months, view request statuses, cancel pending requests, and receive booking-status emails.
- Landlords can review, accept, or reject pending requests, and receive new-request emails.
- Overlapping pending or confirmed stays are blocked. Booking creation and acceptance use a MySQL transaction.
- Tenants can join a seven-day priority waitlist. It does not take payment or reserve/lock the listing; other visitors see aggregate priority interest. Tenants get an expiry reminder, and landlords receive email notifications for new requests.
- Both account roles can upload a profile photo. After a booking is accepted, tenants can upload or remove private PDF/JPG/PNG/WebP documents (up to 5 MB each); only that tenant and the listing landlord can retrieve them through short-lived links. Documents are never sent by email. DigiLocker is not integrated.
- Booking emails include tenant email/phone only when the tenant opts to share contact details for that booking. On acceptance, both parties receive confirmation emails.
- Dashboards show the signed-in user's tenant and/or landlord activity, listing insights, search preferences, photos, and authorized booking documents.

New property photos are stored in Cloudinary. Any pre-existing photos in `backend/wwwroot/uploads` continue to be served while their listings reference them.

## Useful commands

```powershell
dotnet build backend\BharatRent.csproj
Set-Location frontend
npm run build
```

For manual API requests, see [BharatRent.http](./backend/BharatRent.http).
