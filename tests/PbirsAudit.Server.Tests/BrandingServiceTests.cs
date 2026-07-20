using PbirsAudit.Server.Services;
using Xunit;

namespace PbirsAudit.Server.Tests
{
    /// <summary>
    /// Covers the file-backed logo store: save/reload round-trips, version bumping
    /// (the client's cache-busting signal), size-only saves, removal, and resilience
    /// to a corrupt settings file.
    /// </summary>
    public class BrandingServiceTests
    {
        private static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 1, 2, 3, 4 };

        private static BrandingService NewService(TempDir dir) =>
            new(new FakeWebHostEnvironment(dir.Path));

        [Fact]
        public void FreshInstall_HasNoLogo()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);

            Assert.False(svc.HasLogo);
            Assert.Null(svc.Current);
            Assert.Null(svc.GetLogoBytes());
        }

        [Fact]
        public void Save_StoresLogo_AndReloadsFromDisk()
        {
            using var dir = new TempDir();
            NewService(dir).Save(40, Png, "image/png");

            // New instance = app restart; logo and settings must come back from disk.
            var reloaded = NewService(dir);
            Assert.True(reloaded.HasLogo);
            Assert.Equal(Png, reloaded.GetLogoBytes());
            Assert.Equal("image/png", reloaded.Current!.LogoContentType);
            Assert.Equal(40, reloaded.Current.LogoHeightPx);
        }

        [Fact]
        public void Version_Increments_OnEverySave()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);

            svc.Save(34, Png, "image/png");
            var v1 = svc.Current!.Version;
            svc.Save(42, null, null);   // size-only save still bumps the version
            Assert.True(svc.Current!.Version > v1);
        }

        [Fact]
        public void SizeOnlySave_KeepsTheStoredLogo()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);
            svc.Save(34, Png, "image/png");

            svc.Save(48, null, null);

            Assert.True(svc.HasLogo);
            Assert.Equal(Png, svc.GetLogoBytes());
            Assert.Equal("image/png", svc.Current!.LogoContentType);
            Assert.Equal(48, svc.Current.LogoHeightPx);
        }

        [Fact]
        public void RemoveLogo_ClearsImage_ButKeepsSizePreference()
        {
            using var dir = new TempDir();
            var svc = NewService(dir);
            svc.Save(48, Png, "image/png");

            svc.RemoveLogo();

            Assert.False(svc.HasLogo);
            Assert.Null(svc.GetLogoBytes());
            Assert.Equal(48, svc.Current!.LogoHeightPx);

            // And the removal persists across a restart.
            Assert.False(NewService(dir).HasLogo);
        }

        [Fact]
        public void CorruptSettingsFile_IsTreatedAsNoBranding()
        {
            using var dir = new TempDir();
            var appData = Path.Combine(dir.Path, "App_Data");
            Directory.CreateDirectory(appData);
            File.WriteAllText(Path.Combine(appData, "branding.json"), "not json at all");

            var svc = NewService(dir);
            Assert.Null(svc.Current);
            Assert.False(svc.HasLogo);
        }
    }
}
