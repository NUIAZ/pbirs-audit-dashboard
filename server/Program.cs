using PbirsAudit.Server.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddSingleton<IConnectionSettingsService, ConnectionSettingsService>();
builder.Services.AddScoped<IPbiAuditService, PbiAuditService>();

var app = builder.Build();

// Serve the built React client from wwwroot in production. During development the
// client runs on the Vite dev server (port 5173) and proxies /api here.
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapControllers();
app.MapFallbackToFile("index.html");

app.Run();
