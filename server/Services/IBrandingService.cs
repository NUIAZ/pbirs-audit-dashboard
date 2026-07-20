using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Stores the uploaded company logo and its display settings (see
    /// <see cref="BrandingService"/> for the file-backed implementation).
    /// </summary>
    public interface IBrandingService
    {
        /// <summary>Current branding settings, or null when nothing has been saved yet.</summary>
        BrandingSettings? Current { get; }

        /// <summary>True when a custom logo image is stored and readable.</summary>
        bool HasLogo { get; }

        /// <summary>The stored logo bytes, or null when no custom logo exists.</summary>
        byte[]? GetLogoBytes();

        /// <summary>Persists new settings and, optionally, a new logo image.</summary>
        /// <param name="logoHeightPx">Header display height in CSS pixels (already validated/clamped).</param>
        /// <param name="logoBytes">New image bytes, or null to keep the currently stored image.</param>
        /// <param name="contentType">MIME type for <paramref name="logoBytes"/>; ignored when they are null.</param>
        void Save(int logoHeightPx, byte[]? logoBytes, string? contentType);

        /// <summary>Deletes the stored logo image (the size preference is kept).</summary>
        void RemoveLogo();
    }
}
