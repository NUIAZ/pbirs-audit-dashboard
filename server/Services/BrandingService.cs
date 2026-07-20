using System.Text.Json;
using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// File-backed store for the uploaded company logo, mirroring the pattern of
    /// <see cref="ConnectionSettingsService"/>: settings JSON in gitignored App_Data
    /// (branding.json) with the raw image bytes alongside it (logo.bin). Registered as a
    /// singleton so the parsed settings act as a process-wide cache; the image bytes are
    /// small (uploads are capped at 1 MB by the controller) and are cached in memory too,
    /// so serving the logo on every page load never touches disk.
    /// </summary>
    public class BrandingService : IBrandingService
    {
        /// <summary>Indented JSON so the on-disk branding.json stays human-readable/editable.</summary>
        private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

        /// <summary>Absolute path to App_Data/branding.json under the content root.</summary>
        private readonly string _settingsPath;

        /// <summary>Absolute path to App_Data/logo.bin (the uploaded image bytes, any format).</summary>
        private readonly string _logoPath;

        /// <summary>Serializes Save/Remove calls so concurrent writes can't interleave.</summary>
        private readonly object _lock = new();

        /// <summary>In-memory copy of the saved settings; null until something is saved.</summary>
        private BrandingSettings? _current;

        /// <summary>In-memory copy of the logo bytes; null when no custom logo is stored.</summary>
        private byte[]? _logoBytes;

        /// <summary>Resolves file paths and eagerly loads any previously saved branding from disk.</summary>
        /// <param name="env">Provides ContentRootPath, under which App_Data lives.</param>
        public BrandingService(IWebHostEnvironment env)
        {
            var dataDir = Path.Combine(env.ContentRootPath, "App_Data");
            _settingsPath = Path.Combine(dataDir, "branding.json");
            _logoPath = Path.Combine(dataDir, "logo.bin");
            Load();
        }

        /// <inheritdoc />
        public BrandingSettings? Current => _current;

        /// <inheritdoc />
        public bool HasLogo => _logoBytes != null && !string.IsNullOrEmpty(_current?.LogoContentType);

        /// <inheritdoc />
        public byte[]? GetLogoBytes() => _logoBytes;

        /// <inheritdoc />
        public void Save(int logoHeightPx, byte[]? logoBytes, string? contentType)
        {
            lock (_lock)
            {
                // Start from the stored settings so a size-only save keeps the logo's
                // content type, and bump Version so clients re-fetch the (possibly new) image.
                var next = new BrandingSettings
                {
                    LogoContentType = logoBytes != null ? (contentType ?? "") : _current?.LogoContentType ?? "",
                    LogoHeightPx = logoHeightPx,
                    Version = (_current?.Version ?? 0) + 1,
                };

                // First save on a fresh install: App_Data may not exist yet.
                Directory.CreateDirectory(Path.GetDirectoryName(_settingsPath)!);
                if (logoBytes != null) File.WriteAllBytes(_logoPath, logoBytes);
                File.WriteAllText(_settingsPath, JsonSerializer.Serialize(next, JsonOptions));

                _current = next;
                if (logoBytes != null) _logoBytes = logoBytes;
            }
        }

        /// <inheritdoc />
        public void RemoveLogo()
        {
            lock (_lock)
            {
                if (File.Exists(_logoPath)) File.Delete(_logoPath);
                _logoBytes = null;

                // Keep the size preference but clear the content type (the HasLogo signal)
                // and bump Version so cached copies of the old image are abandoned.
                var next = new BrandingSettings
                {
                    LogoContentType = "",
                    LogoHeightPx = _current?.LogoHeightPx ?? 34,
                    Version = (_current?.Version ?? 0) + 1,
                };
                Directory.CreateDirectory(Path.GetDirectoryName(_settingsPath)!);
                File.WriteAllText(_settingsPath, JsonSerializer.Serialize(next, JsonOptions));
                _current = next;
            }
        }

        /// <summary>
        /// Reads previously saved branding at startup. As with the connection settings, any
        /// failure (missing/corrupt file, I/O error) simply yields "no branding" — a bad
        /// file can never prevent startup; the user just re-uploads on the Settings page.
        /// </summary>
        private void Load()
        {
            try
            {
                if (!File.Exists(_settingsPath)) return;
                _current = JsonSerializer.Deserialize<BrandingSettings>(File.ReadAllText(_settingsPath));
                if (_current != null && !string.IsNullOrEmpty(_current.LogoContentType) && File.Exists(_logoPath))
                    _logoBytes = File.ReadAllBytes(_logoPath);
            }
            catch
            {
                _current = null;   // unreadable/corrupt — treat as no branding saved
                _logoBytes = null;
            }
        }
    }
}
