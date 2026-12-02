/**
 * Outbound Mailing Service (Mailtrap.io Integration)
 *
 * Service-layer adapter supporting:
 *   - Mailtrap Sandbox SMTP (sandbox.smtp.mailtrap.io:2525 / 587)
 *   - Mailtrap Sandbox HTTP API (https://sandbox.api.mailtrap.io/api/send/:inboxId)
 *   - Mailtrap Live Sending API (https://send.api.mailtrap.io/api/send)
 *
 * Implemented with Node.js built-in modules (net, tls, crypto, fetch) — zero external dependencies.
 */

const fs = require('fs');
const net = require('net');
const tls = require('tls');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'mail-config.json');
const LOG_FILE = path.join(DATA_DIR, 'mail-log.json');
const MAX_LOGS = 50;
const VALID_MODES = ['sandbox_smtp', 'sandbox_api', 'live_api'];

function sanitizeHeader(value) {
    return String(value || '').replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function isValidEmail(email) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function maskSecret(secret) {
    if (!secret) return '';
    const str = String(secret);
    if (str.length <= 4) return '••••';
    return `${str.slice(0, 2)}${'•'.repeat(Math.min(10, str.length - 4))}${str.slice(-2)}`;
}

function readJsonFile(filePath, fallback) {
    try {
        if (fs.existsSync(filePath)) {
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        }
    } catch (e) {
        // Ignore corrupted cache/log file and return fallback
    }
    return fallback;
}

function writeJsonFile(filePath, data) {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function createSmtpReader(socket) {
    let buffer = '';
    const queue = [];
    let waiter = null;

    function processBuffer() {
        while (true) {
            const newlineIdx = buffer.indexOf('\n');
            if (newlineIdx === -1) break;
            const line = buffer.slice(0, newlineIdx).replace(/\r$/, '');
            buffer = buffer.slice(newlineIdx + 1);
            queue.push(line);
        }
        flushWaiter();
    }

    function flushWaiter() {
        if (!waiter) return;
        for (let i = 0; i < queue.length; i++) {
            const line = queue[i];
            if (/^\d{3}\s/.test(line) || /^\d{3}$/.test(line)) {
                const lines = queue.splice(0, i + 1);
                const code = parseInt(line.slice(0, 3), 10);
                const resolve = waiter.resolve;
                waiter = null;
                resolve({ code, text: lines.join('\n') });
                return;
            }
        }
    }

    const onData = chunk => {
        buffer += chunk.toString('utf8');
        processBuffer();
    };
    const onError = err => {
        if (waiter) {
            const reject = waiter.reject;
            waiter = null;
            reject(err);
        }
    };

    socket.on('data', onData);
    socket.on('error', onError);

    return {
        readResponse() {
            return new Promise((resolve, reject) => {
                waiter = { resolve, reject };
                flushWaiter();
            });
        },
        detach() {
            socket.off('data', onData);
            socket.off('error', onError);
        }
    };
}

class MailService {
    constructor() {
        this._logs = readJsonFile(LOG_FILE, []);
        if (!Array.isArray(this._logs)) this._logs = [];
    }

    getConfig() {
        const stored = readJsonFile(CONFIG_FILE, {});
        const envMode = process.env.MAILTRAP_MODE;
        const mode = VALID_MODES.includes(stored.mode)
            ? stored.mode
            : (VALID_MODES.includes(envMode) ? envMode : 'sandbox_smtp');

        return {
            mode,
            baseUrl: (stored.baseUrl || process.env.APP_BASE_URL || `http://localhost:${process.env.PORT || 8080}`).replace(/\/+$/, ''),
            fromName: sanitizeHeader(stored.fromName || process.env.MAIL_FROM_NAME || 'Alumni Tracking System'),
            fromEmail: sanitizeHeader(stored.fromEmail || process.env.MAIL_FROM_EMAIL || 'noreply@alumni.example.com'),
            host: sanitizeHeader(stored.host || process.env.MAILTRAP_HOST || 'sandbox.smtp.mailtrap.io'),
            port: Number(stored.port || process.env.MAILTRAP_PORT || 2525) || 2525,
            user: String(stored.user ?? process.env.MAILTRAP_USER ?? '').trim(),
            pass: String(stored.pass ?? process.env.MAILTRAP_PASS ?? '').trim(),
            apiToken: String(stored.apiToken ?? process.env.MAILTRAP_API_TOKEN ?? '').trim(),
            inboxId: String(stored.inboxId ?? process.env.MAILTRAP_INBOX_ID ?? '').trim()
        };
    }

    isConfigured(cfg = this.getConfig()) {
        if (cfg.mode === 'sandbox_api') {
            return Boolean(cfg.apiToken && cfg.inboxId);
        }
        if (cfg.mode === 'live_api') {
            return Boolean(cfg.apiToken);
        }
        return Boolean(cfg.host && cfg.port && cfg.user && cfg.pass);
    }

    getConfigStatus() {
        const cfg = this.getConfig();
        return {
            configured: this.isConfigured(cfg),
            mode: cfg.mode,
            baseUrl: cfg.baseUrl,
            fromName: cfg.fromName,
            fromEmail: cfg.fromEmail,
            host: cfg.host,
            port: cfg.port,
            userMasked: maskSecret(cfg.user),
            hasPass: Boolean(cfg.pass),
            hasApiToken: Boolean(cfg.apiToken),
            apiTokenMasked: maskSecret(cfg.apiToken),
            inboxId: cfg.inboxId
        };
    }

    saveConfig(input = {}) {
        const current = readJsonFile(CONFIG_FILE, {});
        const mode = VALID_MODES.includes(input.mode) ? input.mode : (current.mode || 'sandbox_smtp');
        const portNum = Number(input.port);
        const next = {
            mode,
            baseUrl: sanitizeHeader(input.baseUrl || current.baseUrl || ''),
            fromName: sanitizeHeader(input.fromName || current.fromName || ''),
            fromEmail: sanitizeHeader(input.fromEmail || current.fromEmail || ''),
            host: sanitizeHeader(input.host || current.host || 'sandbox.smtp.mailtrap.io'),
            port: Number.isInteger(portNum) && portNum > 0 && portNum <= 65535 ? portNum : (current.port || 2525),
            user: input.user !== undefined && String(input.user).trim() !== '' ? String(input.user).trim() : (current.user || ''),
            pass: input.pass !== undefined && String(input.pass).trim() !== '' ? String(input.pass).trim() : (current.pass || ''),
            apiToken: input.apiToken !== undefined && String(input.apiToken).trim() !== '' ? String(input.apiToken).trim() : (current.apiToken || ''),
            inboxId: input.inboxId !== undefined ? String(input.inboxId).trim() : (current.inboxId || '')
        };

        if (next.fromEmail && !isValidEmail(next.fromEmail)) {
            return { success: false, error: 'Sender email address must be valid.' };
        }

        writeJsonFile(CONFIG_FILE, next);
        return { success: true, status: this.getConfigStatus() };
    }

    getRecentLogs(limit = 20) {
        return this._logs.slice(0, limit);
    }

    _appendLog(entry) {
        this._logs.unshift({
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            ...entry
        });
        if (this._logs.length > MAX_LOGS) {
            this._logs.length = MAX_LOGS;
        }
        try {
            writeJsonFile(LOG_FILE, this._logs);
        } catch (e) {
            // Non-fatal if disk write fails
        }
    }

    async _sendViaHttpApi(cfg, payload) {
        const isSandbox = cfg.mode === 'sandbox_api';
        const endpoint = isSandbox
            ? `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(cfg.inboxId)}`
            : 'https://send.api.mailtrap.io/api/send';

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${cfg.apiToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: { email: cfg.fromEmail, name: cfg.fromName },
                to: [{ email: payload.to }],
                subject: payload.subject,
                text: payload.text,
                html: payload.html,
                category: payload.category || 'Alumni Notification'
            }),
            signal: AbortSignal.timeout(10000)
        });

        const raw = await response.text();
        let data = null;
        try { data = JSON.parse(raw); } catch { data = { raw }; }

        if (!response.ok) {
            const detail = data?.errors ? [].concat(data.errors).join('; ') : (data?.message || raw || `HTTP ${response.status}`);
            throw new Error(`Mailtrap API error (${response.status}): ${detail}`);
        }

        return {
            provider: isSandbox ? 'mailtrap_sandbox_api' : 'mailtrap_live_api',
            messageId: data?.message_ids?.[0] || data?.id || null
        };
    }

    _buildMimeMessage(cfg, payload) {
        const boundary = `----=_AlumniMail_${crypto.randomBytes(12).toString('hex')}`;
        const messageId = `<${crypto.randomUUID()}@${cfg.fromEmail.split('@')[1] || 'alumni.local'}>`;
        const headers = [
            `From: "${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail}>`,
            `To: <${payload.to}>`,
            `Subject: ${sanitizeHeader(payload.subject)}`,
            `Date: ${new Date().toUTCString()}`,
            `Message-ID: ${messageId}`,
            'MIME-Version: 1.0',
            `Content-Type: multipart/alternative; boundary="${boundary}"`
        ];

        const bodyParts = [
            `--${boundary}`,
            'Content-Type: text/plain; charset=utf-8',
            'Content-Transfer-Encoding: 8bit',
            '',
            String(payload.text || '').replace(/\r?\n/g, '\r\n'),
            `--${boundary}`,
            'Content-Type: text/html; charset=utf-8',
            'Content-Transfer-Encoding: 8bit',
            '',
            String(payload.html || '').replace(/\r?\n/g, '\r\n'),
            `--${boundary}--`
        ];

        const raw = `${headers.join('\r\n')}\r\n\r\n${bodyParts.join('\r\n')}`;
        // RFC 5321 dot-stuffing
        const stuffed = raw.split('\r\n').map(line => (line.startsWith('.') ? `.${line}` : line)).join('\r\n');
        return { messageId, data: `${stuffed}\r\n.` };
    }

    async _sendViaSmtp(cfg, payload) {
        const useImplicitTls = cfg.port === 465;
        let socket = useImplicitTls
            ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
            : net.connect({ host: cfg.host, port: cfg.port });

        socket.setTimeout(10000);
        socket.on('timeout', () => socket.destroy(new Error('SMTP connection timed out')));

        await new Promise((resolve, reject) => {
            const event = useImplicitTls ? 'secureConnect' : 'connect';
            socket.once(event, resolve);
            socket.once('error', reject);
        });

        let reader = createSmtpReader(socket);
        const sendCmd = async (cmd, expectedCodes) => {
            socket.write(`${cmd}\r\n`);
            const res = await reader.readResponse();
            if (!expectedCodes.includes(res.code)) {
                throw new Error(`SMTP command failed (${res.code}): ${res.text}`);
            }
            return res;
        };

        try {
            const greeting = await reader.readResponse();
            if (greeting.code !== 220) {
                throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.text}`);
            }

            let ehlo = await sendCmd('EHLO alumni-app.local', [250]);

            if (!useImplicitTls && /STARTTLS/i.test(ehlo.text)) {
                await sendCmd('STARTTLS', [220]);
                reader.detach();
                socket = tls.connect({ socket, servername: cfg.host });
                socket.setTimeout(10000);
                await new Promise((resolve, reject) => {
                    socket.once('secureConnect', resolve);
                    socket.once('error', reject);
                });
                reader = createSmtpReader(socket);
                ehlo = await sendCmd('EHLO alumni-app.local', [250]);
            }

            await sendCmd('AUTH LOGIN', [334]);
            await sendCmd(Buffer.from(cfg.user, 'utf8').toString('base64'), [334]);
            await sendCmd(Buffer.from(cfg.pass, 'utf8').toString('base64'), [235]);

            await sendCmd(`MAIL FROM:<${cfg.fromEmail}>`, [250]);
            await sendCmd(`RCPT TO:<${payload.to}>`, [250, 251]);
            await sendCmd('DATA', [354]);

            const mime = this._buildMimeMessage(cfg, payload);
            await sendCmd(mime.data, [250]);
            try { await sendCmd('QUIT', [221]); } catch { /* Ignore post-delivery QUIT close */ }

            return {
                provider: 'mailtrap_smtp',
                messageId: mime.messageId
            };
        } finally {
            reader.detach();
            socket.destroy();
        }
    }

    /**
     * Send an email via Mailtrap (or record simulated log if credentials are not configured yet).
     * @param {{ to: string, subject: string, text: string, html?: string, category?: string }} options
     */
    async sendMail({ to, subject, text, html, category = 'general' }) {
        const recipient = sanitizeHeader(to);
        if (!isValidEmail(recipient)) {
            return { success: false, delivered: false, error: 'Valid recipient email address is required.' };
        }

        const cfg = this.getConfig();
        const safeSubject = sanitizeHeader(subject || 'Alumni Tracking System Notification');
        const plainText = String(text || '');
        const htmlBody = html || `<p>${escapeHtml(plainText).replace(/\n/g, '<br>')}</p>`;

        if (!this.isConfigured(cfg)) {
            const note = `Mailtrap credentials are not configured (${cfg.mode}). Set them in .env or Admin Panel -> Mail Test.`;
            console.log(`[MailService] Simulated (${category}) -> ${recipient}: ${safeSubject}`);
            this._appendLog({
                category,
                to: recipient,
                subject: safeSubject,
                transport: cfg.mode,
                status: 'simulated',
                detail: note
            });
            return { success: true, delivered: false, simulated: true, transport: cfg.mode, message: note };
        }

        try {
            const payload = { to: recipient, subject: safeSubject, text: plainText, html: htmlBody, category };
            const delivery = cfg.mode === 'sandbox_smtp'
                ? await this._sendViaSmtp(cfg, payload)
                : await this._sendViaHttpApi(cfg, payload);

            this._appendLog({
                category,
                to: recipient,
                subject: safeSubject,
                transport: delivery.provider,
                status: 'sent',
                detail: delivery.messageId ? `Message ID: ${delivery.messageId}` : 'Delivered to Mailtrap'
            });

            return {
                success: true,
                delivered: true,
                simulated: false,
                transport: delivery.provider,
                messageId: delivery.messageId
            };
        } catch (error) {
            console.error(`[MailService] Failed (${category}) -> ${recipient}:`, error.message);
            this._appendLog({
                category,
                to: recipient,
                subject: safeSubject,
                transport: cfg.mode,
                status: 'failed',
                detail: error.message
            });
            return {
                success: false,
                delivered: false,
                simulated: false,
                transport: cfg.mode,
                error: error.message
            };
        }
    }

    _wrapEmailLayout(eyebrow, title, bodyHtml, ctaLabel, ctaUrl) {
        const cta = ctaLabel && ctaUrl
            ? `<p style="margin:24px 0;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#111111;color:#fffefc;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:600;">${escapeHtml(ctaLabel)}</a></p>`
            : '';
        return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#faf9f4;font-family:Inter,system-ui,sans-serif;color:#222222;">
            <div style="max-width:580px;margin:0 auto;background:#fffefc;border:1px solid #efeeeb;border-radius:14px;padding:32px;">
                <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#111111;">${escapeHtml(eyebrow)}</p>
                <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:300;font-size:30px;color:#111111;">${escapeHtml(title)}</h1>
                <div style="font-size:14px;line-height:1.6;color:#333333;">${bodyHtml}</div>
                ${cta}
                <hr style="border:none;border-top:1px solid #efeeeb;margin:24px 0 16px;">
                <p style="margin:0;font-size:12px;color:#777777;">Alumni Tracking System · Outbound Mail Service (Mailtrap.io)</p>
            </div>
        </body></html>`;
    }

    async sendRegistrationEmail(user) {
        const cfg = this.getConfig();
        const fullName = `${user.name || ''} ${user.surname || ''}`.trim() || 'Member';
        const isPending = user.role === 'alumni' && user.alumni_verification === 'pending';
        const loginUrl = `${cfg.baseUrl}/login`;

        const subject = isPending
            ? 'Alumni Network Registration Received (Pending Review)'
            : 'Welcome to the Alumni Network!';
        const statusNote = isPending
            ? 'Your alumni graduation details are currently awaiting administrator verification. You can sign in to view your status.'
            : 'Your account is active and ready. You can now sign in to explore the directory, events, jobs, and mentorship hubs.';

        const text = `Hello ${fullName},\n\nThank you for registering with the Alumni Tracking System as a ${user.role || 'member'}.\n${statusNote}\n\nSign in here: ${loginUrl}\n`;
        const html = this._wrapEmailLayout(
            'Account Registration',
            `Welcome, ${fullName}.`,
            `<p>Thank you for joining the <strong>Alumni Tracking System</strong> with account type <strong>${escapeHtml(user.role || 'member')}</strong>.</p><p>${escapeHtml(statusNote)}</p>`,
            'Sign In to Your Account',
            loginUrl
        );

        return this.sendMail({ to: user.email, subject, text, html, category: 'registration' });
    }

    async sendPasswordResetEmail(user, resetUrl, expiresMinutes = 30) {
        const fullName = `${user.name || ''} ${user.surname || ''}`.trim() || 'Member';
        const subject = 'Reset Your Alumni Network Password';
        const text = `Hello ${fullName},\n\nWe received a request to reset your Alumni Tracking System password.\nOpen the link below within ${expiresMinutes} minutes to set a new password:\n\n${resetUrl}\n\nIf you did not request a password reset, you can safely ignore this email.\n`;
        const html = this._wrapEmailLayout(
            'Security & Password Reset',
            'Reset your password.',
            `<p>Hello ${escapeHtml(fullName)},</p>
             <p>We received a request to reset your password for the Alumni Tracking System. This link expires in <strong>${expiresMinutes} minutes</strong> and can only be used once.</p>
             <p style="font-size:12px;color:#666;word-break:break-all;">Direct link: ${escapeHtml(resetUrl)}</p>
             <p>If you did not request this change, you can safely ignore this email.</p>`,
            'Reset Password',
            resetUrl
        );

        return this.sendMail({ to: user.email, subject, text, html, category: 'password_reset' });
    }

    async sendTestEmail({ to, subject, message, template = 'custom' }) {
        const cfg = this.getConfig();
        if (template === 'registration') {
            return this.sendRegistrationEmail({
                name: 'Test',
                surname: 'Alumnus',
                email: to,
                role: 'alumni',
                alumni_verification: 'approved'
            });
        }
        if (template === 'reset_password') {
            return this.sendPasswordResetEmail(
                { name: 'Test', surname: 'Alumnus', email: to },
                `${cfg.baseUrl}/reset-password?token=sample-preview-token`,
                30
            );
        }

        const safeSubject = sanitizeHeader(subject || 'Mailtrap Test Email — Alumni Tracking System');
        const bodyText = (message || '').trim() || 'This is a test email triggered from the Alumni Tracking System Admin Panel.';
        const html = this._wrapEmailLayout(
            'Admin Mail Test',
            safeSubject,
            `<p>${escapeHtml(bodyText).replace(/\n/g, '<br>')}</p><p style="margin-top:16px;font-size:12px;color:#666;">Mode: <strong>${escapeHtml(cfg.mode)}</strong></p>`,
            'Open Admin Panel',
            `${cfg.baseUrl}/admin/mail-test`
        );

        return this.sendMail({ to, subject: safeSubject, text: bodyText, html, category: 'admin_test' });
    }
}

module.exports = new MailService();
module.exports.MailService = MailService;
