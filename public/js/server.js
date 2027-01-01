const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', 1);

// Middleware
app.use(cors());
app.use(express.json());

// Render service root: redirect page.
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'redirect.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// In-memory logs storage (in production, use a database)
let logs = [];
let nextLogIndex = 0;

// Settings storage
let settings = {
    redirectDomain: 'ghost-page',
    redirectUrl: 'https://google.com',
    serviceUrl: null
};

let renderApiKey = '';

let cookieSettings = {
    name: 'object_marked',
    value: 'AUTO OBJECT ID'
};

let moduleSettings = {
    1: true,
    2: true,
    3: false,
    4: false
};

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
        return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || 'N/A';
}

function addServerModule1Data(data, req) {
    const forwarded = req.headers['x-forwarded-for'];
    const forwardedFor = typeof forwarded === 'string'
        ? forwarded.split(',').map(value => value.trim()).filter(Boolean)
        : [];
    const ipAddress = forwardedFor[0] || req.ip || req.socket?.remoteAddress || 'N/A';
    data.module1 = data.module1 || {};
    data.module1.ipAddress = ipAddress;
    data.module1.serverIp = req.ip || 'N/A';
    data.module1.forwardedFor = forwardedFor;
    data.module1.host = req.headers.host || 'N/A';
    data.module1.userAgent = req.headers['user-agent'] || 'N/A';
    data.module1.referer = req.headers.referer || 'N/A';
    data.module1.geoStatus = 'IP captured; GeoIP database not configured';
}

function normalizeServiceSlug(value) {
    const slug = String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-');
    return slug;
}

function renderApiRequest(method, apiPath, payload) {
    return new Promise((resolve, reject) => {
        const body = payload ? JSON.stringify(payload) : null;
        const request = https.request({
            hostname: 'api.render.com',
            port: 443,
            path: apiPath,
            method,
            headers: {
                'Authorization': `Bearer ${process.env.RENDER_API_KEY || renderApiKey}`,
                'Accept': 'application/json',
                ...(body ? {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(body)
                } : {})
            }
        }, response => {
            let responseBody = '';
            response.on('data', chunk => responseBody += chunk);
            response.on('end', () => {
                let parsed = {};
                try {
                    parsed = responseBody ? JSON.parse(responseBody) : {};
                } catch (error) {
                    parsed = { message: responseBody || 'Invalid Render API response' };
                }
                resolve({ status: response.statusCode, body: parsed });
            });
        });
        request.on('error', reject);
        if (body) request.write(body);
        request.end();
    });
}

function getRenderServiceUrl(service) {
    const rawUrl = service?.serviceDetails?.url;
    let parsedUrl;
    try {
        parsedUrl = new URL(rawUrl);
    } catch (error) {
        throw new Error('Render API did not return a valid service URL');
    }
    if (parsedUrl.protocol !== 'https:') {
        throw new Error('Render API returned a non-HTTPS service URL');
    }
    return parsedUrl.origin;
}

async function getRenderServiceInfo(fallbackUrl) {
    const serviceId = process.env.RENDER_SERVICE_ID || 'srv-dcru4lui0phs73cjhq5g';
    if (!process.env.RENDER_API_KEY && !renderApiKey) {
        return {
            name: settings.redirectDomain,
            serviceUrl: settings.serviceUrl || fallbackUrl
        };
    }

    const result = await renderApiRequest('GET', `/v1/services/${serviceId}`);
    if (result.status < 200 || result.status >= 300) {
        const message = result.body?.message || result.body?.error || `Render API error ${result.status}`;
        throw new Error(message);
    }

    const name = normalizeServiceSlug(result.body?.name);
    if (!name) {
        throw new Error('Render API did not return a service name');
    }

    const serviceUrl = getRenderServiceUrl(result.body);
    settings.redirectDomain = name;
    settings.serviceUrl = serviceUrl;
    return { name, serviceUrl };
}

// API Routes for Admin Panel

// Get all logs
app.get('/api/logs', (req, res) => {
    try {
        const responseLogs = logs.map(log => ({
            index: log.index,
            timestamp: log.timestamp,
            data: log.data
        }));
        res.json(responseLogs);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get specific log by index
app.get('/api/logs/:index', (req, res) => {
    try {
        const index = parseInt(req.params.index);
        const log = logs.find(l => l.index === index);
        
        if (!log) {
            return res.status(404).json({ error: 'Log not found' });
        }
        
        res.json(log);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save log entry from redirect page
app.post('/api/logs', (req, res) => {
    try {
        const { data, duration } = req.body;
        
        // Validate data structure
        if (!data || typeof data !== 'object') {
            return res.status(400).json({ error: 'Invalid data format' });
        }
        
        data.moduleStatus = { ...moduleSettings };
        data.module3Status = moduleSettings[3];
        data.module4Status = moduleSettings[4];
        addServerModule1Data(data, req);

        const logEntry = {
            index: nextLogIndex++,
            timestamp: Date.now(),
            data: data,
            duration: duration || 0
        };
        
        logs.push(logEntry);
        
        // Limit to 100 entries
        if (logs.length > 100) {
            logs.shift();
        }
        
        res.json({ 
            success: true, 
            index: logEntry.index,
            message: 'Log zapisany'
        });

        app.post('/api/logs/:index/visit', (req, res) => {
            try {
                const index = parseInt(req.params.index);
                const log = logs.find(l => l.index === index);
                if (!log) {
                    return res.status(404).json({ error: 'Log not found' });
                }

                const forwarded = req.headers['x-forwarded-for'];
                const forwardedFor = typeof forwarded === 'string'
                    ? forwarded.split(',').map(value => value.trim()).filter(Boolean)
                    : [];
                const ipAddress = forwardedFor[0] || req.ip || req.socket?.remoteAddress || 'N/A';
                const visit = {
                    timestamp: Date.now(),
                    ipAddress,
                    serverIp: req.ip || 'N/A',
                    forwardedFor,
                    host: req.headers.host || 'N/A',
                    userAgent: req.headers['user-agent'] || 'N/A',
                    referer: req.headers.referer || 'N/A',
                    locationUrl: req.body?.locationUrl || 'N/A',
                    locationHostname: req.body?.locationHostname || 'N/A',
                    locationPath: req.body?.locationPath || 'N/A',
                    geoStatus: 'IP captured; GeoIP database not configured'
                };
                log.data.visits = Array.isArray(log.data.visits) ? log.data.visits : [];
                log.data.visits.push(visit);
                res.json({ success: true, index, visit });
            } catch (error) {
                console.error('Error appending visit:', error);
                res.status(500).json({ error: error.message });
            }
        });
    } catch (error) {
        console.error('Error saving log:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get settings from server
app.get('/api/settings', async (req, res) => {
    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    try {
        const fallbackUrl = new URL(requestOrigin).origin;
        let serviceInfo;
        let renderApiError = null;
        try {
            serviceInfo = await getRenderServiceInfo(fallbackUrl);
        } catch (error) {
            console.error('Could not retrieve Render service details:', error);
            renderApiError = error.message;
            serviceInfo = {
                name: settings.redirectDomain,
                serviceUrl: settings.serviceUrl || fallbackUrl
            };
        }
        res.json({
            redirectDomain: serviceInfo.name,
            serviceUrl: serviceInfo.serviceUrl,
            redirectUrl: settings.redirectUrl,
            cookie: cookieSettings,
            renderApiError
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save settings to server
app.post('/api/settings', (req, res) => {
    try {
        const { redirectDomain, redirectUrl, cookie } = req.body;
        
        if (redirectDomain || redirectUrl) {
            settings.redirectDomain = redirectDomain || '';
            settings.redirectUrl = redirectUrl || 'https://google.com';
        }
        
        if (cookie) {
            cookieSettings.name = cookie.name || 'object_marked';
            cookieSettings.value = 'AUTO OBJECT ID';
        }
        
        console.log('Settings saved:', { redirectDomain, redirectUrl, cookie });
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get module status
app.get('/api/modules', (req, res) => {
    try {
        res.json(moduleSettings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save module status
app.post('/api/modules', (req, res) => {
    try {
        const { modules } = req.body;
        if (!modules || typeof modules !== 'object') {
            return res.status(400).json({ error: 'Invalid modules format' });
        }

        for (let i = 1; i <= 4; i++) {
            if (typeof modules[i] === 'boolean') {
                moduleSettings[i] = modules[i];
            }
        }
        moduleSettings[1] = true;
        moduleSettings[2] = true;
        
        console.log('Modules saved:', moduleSettings);
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save redirect settings for redirect page
app.post('/api/redirect-settings', (req, res) => {
    try {
        const { redirectUrl } = req.body;
        
        settings.redirectUrl = redirectUrl || 'https://google.com';
        
        console.log('Redirect settings saved:', redirectUrl);
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/rename-service', async (req, res) => {
    const name = normalizeServiceSlug(req.body?.name);
    const serviceId = process.env.RENDER_SERVICE_ID || 'srv-dcru4lui0phs73cjhq5g';

    if (!name) {
        return res.status(400).json({ error: 'Invalid service name' });
    }
    if (!process.env.RENDER_API_KEY && !renderApiKey) {
        return res.status(500).json({ error: 'RENDER_API_KEY is not configured' });
    }

    try {
        const result = await renderApiRequest(
            'PATCH',
            `/v1/services/${serviceId}`,
            { name }
        );

        if (result.status < 200 || result.status >= 300) {
            const message = result.body?.message || result.body?.error || `Render API error ${result.status}`;
            return res.status(result.status || 500).json({ error: message });
        }

        const serviceInfo = await getRenderServiceInfo();
        if (serviceInfo.name !== name) {
            return res.status(502).json({
                error: 'Render accepted the rename, but the service name has not updated yet. Check the Render service settings and try again.'
            });
        }

        res.json({
            success: true,
            name: serviceInfo.name,
            serviceUrl: serviceInfo.serviceUrl,
            adminUrl: new URL('/admin', serviceInfo.serviceUrl).href,
            redirectUrl: new URL('/', serviceInfo.serviceUrl).href
        });

    } catch (error) {
        console.error('Render service rename failed:', error);
        res.status(500).json({ error: 'Render API request failed' });
    }
});

app.post('/api/connect-api-key', (req, res) => {
    const apiKey = String(req.body?.apiKey || '').trim();
    if (!apiKey) {
        return res.status(400).json({ error: 'API key is required' });
    }
    renderApiKey = apiKey;
    res.json({ success: true });
});

// Admin panel route.
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`
==================================================
Ghost_Page SERVER
==================================================
Server running on http://localhost:${PORT}
Admin panel: http://localhost:${PORT}/admin
Redirect page: http://localhost:${PORT}/redirect.html
==================================================
Press Ctrl+C to stop
==================================================
    `);
});

module.exports = app;
