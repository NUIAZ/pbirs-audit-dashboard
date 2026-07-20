import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite serves the client on :5173 and proxies /api to the .NET server on :5210.
// Build: output goes straight into the server's wwwroot so `dotnet run` serves the whole app.
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:5210',
                changeOrigin: true,
            },
        },
    },
    build: {
        outDir: '../server/wwwroot',
        emptyOutDir: true,
    },
});
