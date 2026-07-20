using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using PbirsAudit.Server.Controllers;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;
using Xunit;

namespace PbirsAudit.Server.Tests
{
    /// <summary>
    /// Covers the branding API's upload validation (format allow-list, base64, size cap),
    /// the height clamp, logo serving, and the remove flow.
    /// </summary>
    public class BrandingControllerTests
    {
        private static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 1, 2, 3, 4 };

        private static BrandingController NewController(TempDir dir)
        {
            var controller = new BrandingController(new BrandingService(new FakeWebHostEnvironment(dir.Path)))
            {
                // GetLogo writes a Cache-Control header, which needs a real HttpContext.
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() },
            };
            return controller;
        }

        private static BrandingUpdate PngUpload(int height = 34) => new()
        {
            LogoBase64 = Convert.ToBase64String(Png),
            ContentType = "image/png",
            LogoHeightPx = height,
        };

        [Fact]
        public void Update_RejectsDisallowedContentType()
        {
            using var dir = new TempDir();
            var update = PngUpload();
            update.ContentType = "application/x-msdownload";

            Assert.IsType<BadRequestObjectResult>(NewController(dir).Update(update));
        }

        [Fact]
        public void Update_RejectsInvalidBase64()
        {
            using var dir = new TempDir();
            var update = PngUpload();
            update.LogoBase64 = "!!! definitely not base64 !!!";

            Assert.IsType<BadRequestObjectResult>(NewController(dir).Update(update));
        }

        [Fact]
        public void Update_RejectsOversizedUpload()
        {
            using var dir = new TempDir();
            var update = PngUpload();
            update.LogoBase64 = Convert.ToBase64String(new byte[1024 * 1024 + 1]);   // 1 MB + 1 byte

            Assert.IsType<BadRequestObjectResult>(NewController(dir).Update(update));
        }

        [Theory]
        [InlineData(500, 52)]   // clamped down to the max
        [InlineData(1, 16)]     // clamped up to the min
        [InlineData(34, 34)]    // in-range passes through
        public void Update_ClampsHeightToSaneRange(int requested, int expected)
        {
            using var dir = new TempDir();
            var result = Assert.IsType<OkObjectResult>(NewController(dir).Update(PngUpload(requested)));
            var dto = Assert.IsType<BrandingDto>(result.Value);

            Assert.Equal(expected, dto.LogoHeightPx);
        }

        [Fact]
        public void GetLogo_WithoutStoredLogo_Returns404()
        {
            using var dir = new TempDir();
            Assert.IsType<NotFoundResult>(NewController(dir).GetLogo());
        }

        [Fact]
        public void Update_SavesLogo_AndGetLogoServesItBack()
        {
            using var dir = new TempDir();
            var controller = NewController(dir);

            var saved = Assert.IsType<OkObjectResult>(controller.Update(PngUpload()));
            Assert.True(Assert.IsType<BrandingDto>(saved.Value).HasLogo);

            var file = Assert.IsType<FileContentResult>(controller.GetLogo());
            Assert.Equal(Png, file.FileContents);
            Assert.Equal("image/png", file.ContentType);
        }

        [Fact]
        public void Update_RemoveLogo_RevertsToDefault()
        {
            using var dir = new TempDir();
            var controller = NewController(dir);
            controller.Update(PngUpload(40));

            var result = Assert.IsType<OkObjectResult>(controller.Update(new BrandingUpdate
            {
                RemoveLogo = true,
                LogoHeightPx = 40,
            }));
            var dto = Assert.IsType<BrandingDto>(result.Value);

            Assert.False(dto.HasLogo);
            Assert.Equal(40, dto.LogoHeightPx);   // size preference survives removal
            Assert.IsType<NotFoundResult>(controller.GetLogo());
        }
    }
}
