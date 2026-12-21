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
    },

    formatApiError(err, fallback = '') {
        const defaultMsg = fallback || (this.isArabic ? 'حدث خطأ أثناء تنفيذ الطلب. يرجى المحاولة مرة أخرى.' : 'Request failed. Please check your input and try again.');
        if (!err) return defaultMsg;
        if (typeof err === 'string') return err.trim() || defaultMsg;
        if (err.detail && typeof err.detail === 'string') return err.detail;
        if (err.error && typeof err.error === 'string') return err.error;
        if (err.message && typeof err.message === 'string') return err.message;
        if (typeof err === 'object') {
            const parts = [];
            for (const [k, v] of Object.entries(err)) {
                const label = k === 'non_field_errors' ? '' : `${k.replace(/_/g, ' ')}: `;
                if (Array.isArray(v)) {
                    parts.push(`${label}${v.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(', ')}`);
                } else if (typeof v === 'string') {
                    parts.push(`${label}${v}`);
                }
            }
            if (parts.length > 0) return parts.join(' | ');
        }
        return defaultMsg;
    }
};
