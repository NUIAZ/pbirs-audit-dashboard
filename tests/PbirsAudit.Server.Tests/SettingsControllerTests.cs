using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using PbirsAudit.Server.Controllers;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;
using Xunit;

namespace PbirsAudit.Server.Tests
{
    /// <summary>
    /// Covers the Settings API's validation rules and its two security conventions:
    /// the stored password is never present on the response DTO, and an empty incoming
    /// password means "keep the stored one".
    /// </summary>
    public class SettingsControllerTests
    {
        private static SettingsController NewController(TempDir dir, out ConnectionSettingsService service)
        {
            service = new ConnectionSettingsService(new FakeWebHostEnvironment(dir.Path), TestSupport.Config());
            return new SettingsController(service, NullLogger<SettingsController>.Instance);
        }

        private static ConnectionSettingsUpdate ValidUpdate() => new()
        {
            Server = "MYPBISERVER",
            Database = "ReportServer",
            AuthMode = "sql",
            Username = "reader",
            Password = "pw1",
            TrustServerCertificate = true,
        };

        [Theory]
        [InlineData("", "ReportServer", "sql", "u")]        // missing server
        [InlineData("HOST", "", "sql", "u")]                // missing database
        [InlineData("HOST", "ReportServer", "kerberos", "u")] // unknown auth mode
        [InlineData("HOST", "ReportServer", "sql", "")]     // sql auth requires a username
        public void Update_InvalidInput_ReturnsBadRequest(string server, string database, string authMode, string username)
        {
            using var dir = new TempDir();
            var controller = NewController(dir, out _);

            var result = controller.Update(new ConnectionSettingsUpdate
            {
                Server = server,
                Database = database,
                AuthMode = authMode,
                Username = username,
            });

            Assert.IsType<BadRequestObjectResult>(result);
        }

        [Fact]
        public void Update_ValidInput_SavesAndReturnsDto()
        {
            using var dir = new TempDir();
            var controller = NewController(dir, out var service);

            var result = Assert.IsType<OkObjectResult>(controller.Update(ValidUpdate()));
            var dto = Assert.IsType<ConnectionSettingsDto>(result.Value);

            Assert.Equal("MYPBISERVER", dto.Server);
            Assert.True(dto.HasPassword);
            Assert.Equal("file", dto.Source);
            Assert.Equal("pw1", service.Current!.Password);   // stored server-side only
        }

        [Fact]
        public void Update_EmptyPassword_KeepsTheStoredOne()
        {
            using var dir = new TempDir();
            var controller = NewController(dir, out var service);
            controller.Update(ValidUpdate());

            // Second save without a password (the client can never round-trip it).
            var update = ValidUpdate();
            update.Password = null;
            update.Server = "NEWHOST";
            var result = Assert.IsType<OkObjectResult>(controller.Update(update));
            var dto = Assert.IsType<ConnectionSettingsDto>(result.Value);

            Assert.Equal("pw1", service.Current!.Password);   // unchanged
            Assert.Equal("NEWHOST", service.Current.Server);  // but other fields updated
            Assert.True(dto.HasPassword);
        }

        [Fact]
        public void Update_TrimsCopyPasteWhitespace()
        {
            using var dir = new TempDir();
            var controller = NewController(dir, out var service);

            var update = ValidUpdate();
            update.Server = "  MYPBISERVER  ";
            update.Username = " reader ";
            controller.Update(update);

            Assert.Equal("MYPBISERVER", service.Current!.Server);
            Assert.Equal("reader", service.Current.Username);
        }

        [Fact]
        public void ResponseDto_HasNoPasswordProperty_ByDesign()
        {
            // The client-safe DTO must be structurally incapable of leaking the secret:
            // no serializer setting can expose a property that doesn't exist.
            Assert.Null(typeof(ConnectionSettingsDto).GetProperty("Password"));
        }

        [Fact]
        public void Get_Unconfigured_ReturnsDefaults()
        {
            using var dir = new TempDir();
            var controller = NewController(dir, out _);

            var result = Assert.IsType<OkObjectResult>(controller.Get());
            var dto = Assert.IsType<ConnectionSettingsDto>(result.Value);

            Assert.Equal("ReportServer", dto.Database);   // sensible PBIRS default
            Assert.False(dto.IsConfigured);
            Assert.False(dto.HasPassword);
            Assert.Null(dto.Source);
        }
    }
}
