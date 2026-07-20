using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;
using Xunit;

namespace PbirsAudit.Server.Tests
{
    /// <summary>
    /// Covers the connection-string builder (auth modes, encryption defaults, and the
    /// escaping that keeps hostile values from breaking out of their key) and the
    /// file-vs-environment persistence/precedence rules.
    /// </summary>
    public class ConnectionSettingsServiceTests
    {
        private static ConnectionSettingsService NewService(TempDir dir, string? envConnection = null) =>
            new(new FakeWebHostEnvironment(dir.Path), TestSupport.Config(envConnection));

        private static ConnectionSettings SqlSettings() => new()
        {
            Server = "MYPBISERVER",
            Database = "ReportServer",
            AuthMode = "sql",
            Username = "pbirs_audit_reader",
            Password = "s3cret!",
            TrustServerCertificate = true,
        };

        [Fact]
        public void BuildConnectionString_SqlAuth_IncludesCredentials()
        {
            using var dir = new TempDir();
            var cs = NewService(dir).BuildConnectionString(SqlSettings());

            var b = new SqlConnectionStringBuilder(cs);
            Assert.Equal("MYPBISERVER", b.DataSource);
            Assert.Equal("ReportServer", b.InitialCatalog);
            Assert.Equal("pbirs_audit_reader", b.UserID);
            Assert.Equal("s3cret!", b.Password);
            Assert.False(b.IntegratedSecurity);
        }

        [Fact]
        public void BuildConnectionString_WindowsAuth_UsesIntegratedSecurity_WithoutCredentials()
        {
            using var dir = new TempDir();
            var settings = SqlSettings();
            settings.AuthMode = "windows";
            var cs = NewService(dir).BuildConnectionString(settings);

            var b = new SqlConnectionStringBuilder(cs);
            Assert.True(b.IntegratedSecurity);
            Assert.Equal("", b.UserID);
            Assert.Equal("", b.Password);
        }

        [Fact]
        public void BuildConnectionString_AlwaysEncrypts_AndHonorsTrustFlag()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);

            var trusting = SqlSettings();
            var strict = SqlSettings();
            strict.TrustServerCertificate = false;

            Assert.True(new SqlConnectionStringBuilder(svc.BuildConnectionString(trusting)).TrustServerCertificate);
            Assert.False(new SqlConnectionStringBuilder(svc.BuildConnectionString(strict)).TrustServerCertificate);
            // Encryption is requested in both cases (SqlConnectionEncryptOption converts to bool).
            bool encrypts = new SqlConnectionStringBuilder(svc.BuildConnectionString(trusting)).Encrypt;
            Assert.True(encrypts);
        }

        [Fact]
        public void BuildConnectionString_EscapesHostileValues()
        {
            using var dir = new TempDir();
            var settings = SqlSettings();
            // Values with ';' and '=' would corrupt a naively concatenated string; the
            // builder must quote them so they round-trip intact (and can't inject keys).
            settings.Password = "p@ss;Encrypt=False";
            settings.Username = "user;name=oops";

            var cs = NewService(dir).BuildConnectionString(settings);
            var b = new SqlConnectionStringBuilder(cs);

            Assert.Equal("p@ss;Encrypt=False", b.Password);
            Assert.Equal("user;name=oops", b.UserID);
            bool stillEncrypts = b.Encrypt;   // the smuggled Encrypt=False did NOT take effect
            Assert.True(stillEncrypts);
        }

        [Fact]
        public void Save_ThenReload_RoundTripsThroughDisk()
        {
            using var dir = new TempDir();
            NewService(dir).Save(SqlSettings());

            // A brand-new instance simulates an app restart reading the saved file.
            var reloaded = NewService(dir);
            Assert.NotNull(reloaded.Current);
            Assert.Equal("MYPBISERVER", reloaded.Current!.Server);
            Assert.Equal("s3cret!", reloaded.Current.Password);
            Assert.Equal("file", reloaded.Source);
        }

        [Fact]
        public void Unconfigured_HasNoSource_AndNoConnectionString()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);

            Assert.False(svc.IsConfigured);
            Assert.Null(svc.Source);
            Assert.Null(svc.GetConnectionString());
        }

        [Fact]
        public void EnvironmentConnection_IsUsed_UntilAFileIsSaved()
        {
            const string envCs = "Server=ENVHOST;Database=ReportServer;Integrated Security=True";
            using var dir = new TempDir();
            var svc = NewService(dir, envCs);

            // Environment-only: configured, sourced from environment, used verbatim.
            Assert.True(svc.IsConfigured);
            Assert.Equal("environment", svc.Source);
            Assert.Equal(envCs, svc.GetConnectionString());

            // A saved file always wins over the environment value.
            svc.Save(SqlSettings());
            Assert.Equal("file", svc.Source);
            Assert.Contains("MYPBISERVER", svc.GetConnectionString());
        }

        [Fact]
        public void CorruptSettingsFile_IsTreatedAsUnconfigured()
        {
            using var dir = new TempDir();
            var appData = Path.Combine(dir.Path, "App_Data");
            Directory.CreateDirectory(appData);
            File.WriteAllText(Path.Combine(appData, "connection.json"), "{ not valid json !!");

            // A bad file must never prevent startup — it just reads as "nothing saved".
            var svc = NewService(dir);
            Assert.Null(svc.Current);
            Assert.False(svc.IsConfigured);
        }
    }
}
