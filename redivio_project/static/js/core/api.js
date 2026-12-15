// Redivio Core API & CSRF Helpers

export function getCookieValue(name) {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            if (cookie.substring(0, name.length + 1) === (name + '=')) {
                cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                break;
            }
        }
    }
    return cookieValue;
}

export const apiMethods = {
    getCookie(name) {
        return getCookieValue(name);
    },

    getCsrfToken() {
        return getCookieValue('csrftoken');
    },

    async apiFetch(url, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        const headers = { ...(options.headers || {}) };
        if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
            headers['X-CSRFToken'] = headers['X-CSRFToken'] || getCookieValue('csrftoken');
        }
        if (options.json !== undefined) {
            headers['Content-Type'] = 'application/json';
            options = { ...options, body: JSON.stringify(options.json) };
            delete options.json;
        }
        return fetch(url, { ...options, method, headers });
    }
};
