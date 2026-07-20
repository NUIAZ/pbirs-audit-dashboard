// Application entry point (ASP.NET Core 8 minimal-hosting style).
//
// The server has two jobs:
//   1. Expose a small JSON API under /api/* (see Controllers/) that reads audit data
//      from a Power BI Report Server's ReportServer database (dbo.ExecutionLog3 view
//      and dbo.Catalog table).
//   2. Serve the pre-built React single-page app as static files from wwwroot/.

using PbirsAudit.Server.Services;

var builder = WebApplication.CreateBuilder(args);

// Attribute-routed API controllers ([ApiController] classes under Controllers/).
builder.Services.AddControllers();

// Singleton: the connection settings are process-wide state (one settings file, one
// in-memory cache of it), so a single shared instance is both correct and cheap.
builder.Services.AddSingleton<IConnectionSettingsService, ConnectionSettingsService>();
builder.Services.AddSingleton<IBrandingService, BrandingService>();

// Scoped: one audit-service instance per HTTP request. The service is stateless apart
// from its reference to the settings singleton, so scoped is a safe default lifetime.
builder.Services.AddScoped<IPbiAuditService, PbiAuditService>();

var app = builder.Build();

// Serve the built React client from wwwroot in production. During development the
// client runs on the Vite dev server (port 5173) and proxies /api here.
// UseDefaultFiles rewrites "/" to "/index.html" so UseStaticFiles can serve it.
app.UseDefaultFiles();
app.UseStaticFiles();

// Wire up the attribute-routed API endpoints (/api/app, /api/settings, /api/pbiserver).
app.MapControllers();

// SPA fallback: any request that matched neither a static file nor an API route is
// answered with index.html, letting the React client-side router handle deep links
// (e.g. a browser refresh on /settings).
app.MapFallbackToFile("index.html");

app.Run();
