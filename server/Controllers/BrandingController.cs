using Microsoft.AspNetCore.Mvc;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    /// <summary>
    /// Backs the branding section of the Settings page ("api/branding"): upload a company
    /// logo and choose its header display size. The image travels to the server as base64
    /// JSON (uploads are small — capped at 1 MB) and is served back as a normal image
    /// response, so the header can simply point an &lt;img&gt; at GET api/branding/logo.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class BrandingController : ControllerBase
    {
        /// <summary>Upload size cap. Header logos are tiny; 1 MB is generous.</summary>
        private const int MaxLogoBytes = 1024 * 1024;

        /// <summary>Bounds for the header display height, chosen to fit the 64px header bar.</summary>
        private const int MinHeightPx = 16, MaxHeightPx = 52;

        /// <summary>Image formats the header can render directly in an &lt;img&gt; tag.</summary>
        private static readonly string[] AllowedContentTypes =
            { "image/png", "image/jpeg", "image/svg+xml", "image/webp", "image/gif" };

        /// <summary>File-backed logo/settings store (singleton).</summary>
        private readonly IBrandingService _branding;

        /// <summary>Constructor; dependencies are injected by the ASP.NET Core DI container.</summary>
        public BrandingController(IBrandingService branding)
        {
            _branding = branding;
        }

        /// <summary>
        /// GET api/branding — current branding state for the header and the Settings form.
        /// Never includes the image itself; the client loads that from
        /// <see cref="GetLogo"/> using <see cref="BrandingDto.Version"/> as a cache key.
        /// </summary>
        [HttpGet]
        public IActionResult Get() => Ok(ToDto());

        /// <summary>
        /// GET api/branding/logo — the uploaded logo image, served with its stored MIME
        /// type. The client always requests this with a ?v=N cache-buster (the saved
        /// Version), so a long browser cache lifetime is safe: a new save changes N and
        /// therefore the URL.
        /// </summary>
        /// <returns>The image bytes, or 404 when no custom logo is stored.</returns>
        [HttpGet("logo")]
        public IActionResult GetLogo()
        {
            var bytes = _branding.GetLogoBytes();
            var contentType = _branding.Current?.LogoContentType;
            if (bytes == null || string.IsNullOrEmpty(contentType)) return NotFound();

            Response.Headers.CacheControl = "public, max-age=31536000, immutable";
            return File(bytes, contentType);
        }

        /// <summary>
        /// PUT api/branding — save the display size and, optionally, a new logo image
        /// (LogoBase64 + ContentType) or remove the stored one (RemoveLogo). Height is
        /// clamped rather than rejected — a slider client can't reasonably send an
        /// out-of-range value except through tampering, and clamping keeps the header sane.
        /// </summary>
        /// <param name="update">The submitted branding form values.</param>
        /// <returns>400 with a message on validation failure; otherwise 200 with the saved state.</returns>
        [HttpPut]
        public IActionResult Update([FromBody] BrandingUpdate update)
        {
            var height = Math.Clamp(update.LogoHeightPx, MinHeightPx, MaxHeightPx);

            if (update.RemoveLogo)
            {
                _branding.RemoveLogo();
                _branding.Save(height, null, null);   // persist the (possibly changed) size
                return Ok(ToDto());
            }

            byte[]? logoBytes = null;
            if (!string.IsNullOrEmpty(update.LogoBase64))
            {
                // New image upload: decode and validate before anything touches disk.
                if (string.IsNullOrEmpty(update.ContentType) || !AllowedContentTypes.Contains(update.ContentType))
                    return BadRequest(new { message = "Logo must be a PNG, JPEG, SVG, WebP, or GIF image." });

                try
                {
                    logoBytes = Convert.FromBase64String(update.LogoBase64);
                }
                catch (FormatException)
                {
                    return BadRequest(new { message = "Logo upload was not valid base64 data." });
                }

                if (logoBytes.Length == 0) return BadRequest(new { message = "Logo upload was empty." });
                if (logoBytes.Length > MaxLogoBytes) return BadRequest(new { message = "Logo must be 1 MB or smaller." });
            }

            _branding.Save(height, logoBytes, update.ContentType);
            return Ok(ToDto());
        }

        /// <summary>Builds the client-safe view of the current branding state.</summary>
        private BrandingDto ToDto() => new()
        {
            HasLogo = _branding.HasLogo,
            LogoHeightPx = _branding.Current?.LogoHeightPx ?? 34,
            Version = _branding.Current?.Version ?? 0,
        };
    }
}
