const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', 1);

// Middleware
app.use(cors());
app.use(express.json());

// Render service root: collect data and redirect immediately.
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'redirect.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// In-memory logs storage (in production, use a database)
let logs = [];
let nextLogIndex = 0;

// Settings storage
let settings = {
    redirectDomain: '',
    redirectUrl: 'https://google.com'
};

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
app.get('/api/settings', (req, res) => {
    try {
        res.json({
            redirectDomain: settings.redirectDomain,
            redirectUrl: settings.redirectUrl,
            cookie: cookieSettings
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

// Admin panel route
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
