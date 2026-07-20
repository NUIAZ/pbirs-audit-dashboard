import axios from 'axios';

// Same-origin API. In development the Vite dev server proxies /api to the .NET backend.
const api = axios.create({
    headers: { 'Content-Type': 'application/json' },
    timeout: 60000,
});

export default api;
