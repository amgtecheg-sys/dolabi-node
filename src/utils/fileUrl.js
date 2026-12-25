const fileUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) {
        try {
            const parsed = new URL(path);
            if (parsed.pathname.startsWith('/uploads/')) {
                const base = process.env.BASE_URL || '';
                return base ? `${base.replace(/\/$/, '')}${parsed.pathname}` : parsed.pathname;
            }
        } catch (_err) {}
        return path;
    }
    return `${String(process.env.BASE_URL || '').replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
};

module.exports = fileUrl;
