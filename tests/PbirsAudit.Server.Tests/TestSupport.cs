using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;

namespace PbirsAudit.Server.Tests
{
    /// <summary>
    /// A disposable temporary directory standing in for the server's content root, so
    /// each test gets an isolated App_Data and never touches real saved settings.
    /// </summary>
    public sealed class TempDir : IDisposable
    {
        public string Path { get; } =
            System.IO.Path.Combine(System.IO.Path.GetTempPath(), "pbirs-tests-" + Guid.NewGuid().ToString("N"));

        public TempDir() => Directory.CreateDirectory(Path);

        public void Dispose()
        {
            try { Directory.Delete(Path, recursive: true); } catch { /* best effort */ }
        }
    }

    /// <summary>
    /// Minimal IWebHostEnvironment: the services under test only read ContentRootPath.
    /// </summary>
    public sealed class FakeWebHostEnvironment : IWebHostEnvironment
    {
        public FakeWebHostEnvironment(string contentRoot) => ContentRootPath = contentRoot;

        public string ContentRootPath { get; set; }
        public string ApplicationName { get; set; } = "PbirsAudit.Tests";
        public string EnvironmentName { get; set; } = "Development";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }

    /// <summary>Shared factory helpers for the bits every service test needs.</summary>
    public static class TestSupport
    {
        /// <summary>An in-memory IConfiguration, optionally carrying the environment connection string.</summary>
        public static IConfiguration Config(string? environmentConnection = null)
        {
            var values = new Dictionary<string, string?>();
            if (environmentConnection != null)
                values["ReportServerDatabase:Connection"] = environmentConnection;
            return new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        }
    }
}
