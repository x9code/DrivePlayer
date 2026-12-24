import axios from 'axios';

const apiOrigin = new URL(import.meta.env.VITE_API_URL || window.location.origin, window.location.origin).origin;
const api = axios.create();

// Never send DrivePlayer credentials to an artwork/lyrics provider or another host.
api.interceptors.request.use(config => {
    const url = new URL(config.url || '/', config.baseURL || window.location.origin);
    if (url.origin === apiOrigin && url.pathname.startsWith('/api/')) {
        config.withCredentials = true;
        const token = localStorage.getItem('driveplayer_token');
        if (token && !config.headers.has('Authorization')) config.headers.set('Authorization', 'Bearer ' + token);
    }
    return config;
}, undefined, { synchronous: true });

export default api;
