namespace PbirsAudit.Server.Models
{
    /// <summary>
    /// Branding preferences saved from the Settings page — currently the uploaded company
    /// logo's metadata and its display size in the header. Persisted to
    /// App_Data/branding.json (gitignored); the logo image bytes themselves live next to
    /// it in App_Data/logo.bin so the JSON stays small and human-readable.
    /// </summary>
    public class BrandingSettings
    {
        /// <summary>MIME type of the uploaded logo (e.g. "image/png"); used verbatim when serving it back.</summary>
        public string LogoContentType { get; set; } = "";

        /// <summary>Rendered height of the header logo in CSS pixels (width scales to keep aspect ratio).</summary>
        public int LogoHeightPx { get; set; } = 34;

        /// <summary>
        /// Monotonically increasing save counter. The client appends it to the logo URL
        /// (?v=N) so browsers cache the image aggressively yet always fetch a fresh copy
        /// the moment a new logo is saved.
        /// </summary>
        public long Version { get; set; }
    }

    /// <summary>
    /// Branding as sent to the client. The image itself is not embedded here — the client
    /// loads it separately from GET api/branding/logo, keyed by <see cref="Version"/>.
    /// </summary>
    public class BrandingDto
    {
        /// <summary>True when a custom logo has been uploaded; false means the built-in default is shown.</summary>
        public bool HasLogo { get; set; }
        /// <summary>Rendered height of the header logo in CSS pixels.</summary>
        public int LogoHeightPx { get; set; } = 34;
        /// <summary>Cache-busting counter for the logo URL (see <see cref="BrandingSettings.Version"/>).</summary>
        public long Version { get; set; }
    }

    /// <summary>
    /// Branding update from the client (PUT api/branding body). The logo is optional on
    /// every save: omitting <see cref="LogoBase64"/> keeps the currently stored image and
    /// just applies the new size, while <see cref="RemoveLogo"/> deletes it and reverts
    /// the header to the built-in default.
    /// </summary>
    public class BrandingUpdate
    {
        /// <summary>New logo image as base64 (raw bytes, no data: URL prefix), or null to keep the stored one.</summary>
        public string? LogoBase64 { get; set; }
        /// <summary>MIME type accompanying <see cref="LogoBase64"/>; required when it is set.</summary>
        public string? ContentType { get; set; }
        /// <summary>Desired header logo height in CSS pixels; clamped server-side to a sane range.</summary>
        public int LogoHeightPx { get; set; } = 34;
        /// <summary>True to delete the stored logo (takes precedence over <see cref="LogoBase64"/>).</summary>
        public bool RemoveLogo { get; set; }
    }
}
