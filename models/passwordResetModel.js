/**
 * Password Reset Token Model
 *
 * Manages single-use, time-limited password reset tokens.
 * Raw tokens are returned once for email delivery; only SHA-256 hashes are persisted
 * in PostgreSQL (with automatic local JSON fallback when the database is unavailable).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../config/db');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'password_resets.json');

function hashToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

class PasswordResetModel {
    constructor() {
        this.tokens = [];
        this.currentId = 1;
        this._loadFallback();
    }

    _loadFallback() {
        try {
            if (fs.existsSync(DATA_FILE)) {
                const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
                if (Array.isArray(parsed)) {
                    this.tokens = parsed;
                    if (this.tokens.length > 0) {
                        this.currentId = Math.max(...this.tokens.map(t => t.id || 0)) + 1;
                    }
                }
            }
        } catch {
            this.tokens = [];
        }
    }

    _saveFallback() {
        try {
            if (!fs.existsSync(DATA_DIR)) {
                fs.mkdirSync(DATA_DIR, { recursive: true });
            }
            fs.writeFileSync(DATA_FILE, JSON.stringify(this.tokens, null, 2), 'utf8');
        } catch {
            // Non-fatal fallback
        }
    }

    /**
     * Issue a new password reset token for a user, invalidating any prior unused tokens.
     * @param {number} userId
     * @param {number} [ttlMinutes=30]
     */
    async createToken(userId, ttlMinutes = 30) {
        const numericUserId = Number(userId);
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashToken(rawToken);
        const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

        try {
            await db.query(
                'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL;',
                [numericUserId]
            );
            const res = await db.query(
                `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
                 VALUES ($1, $2, $3)
                 RETURNING id, user_id, expires_at;`,
                [numericUserId, tokenHash, expiresAt.toISOString()]
            );
            if (res.rows.length > 0) {
                return {
                    id: Number(res.rows[0].id),
                    userId: numericUserId,
                    rawToken,
                    expiresAt: res.rows[0].expires_at,
                    expiresMinutes: ttlMinutes
                };
            }
        } catch (error) {
            if (db.isConnected) throw error;
        }

        const nowIso = new Date().toISOString();
        this.tokens = this.tokens.map(t =>
            t.user_id === numericUserId && !t.used_at ? { ...t, used_at: nowIso } : t
        );
        const record = {
            id: this.currentId++,
            user_id: numericUserId,
            token_hash: tokenHash,
            expires_at: expiresAt.toISOString(),
            used_at: null,
            created_at: nowIso
        };
        this.tokens.push(record);
        this._saveFallback();

        return {
            id: record.id,
            userId: numericUserId,
            rawToken,
            expiresAt: record.expires_at,
            expiresMinutes: ttlMinutes
        };
    }

    /**
     * Verify whether a raw token is valid, unused, and unexpired.
     * @param {string} rawToken
     */
    async verifyToken(rawToken) {
        if (!rawToken || typeof rawToken !== 'string' || !/^[a-f0-9]{64}$/i.test(rawToken.trim())) {
            return { valid: false };
        }
        const tokenHash = hashToken(rawToken.trim());

        try {
            const res = await db.query(
                `SELECT id, user_id, expires_at, used_at
                 FROM password_reset_tokens
                 WHERE token_hash = $1
                 LIMIT 1;`,
                [tokenHash]
            );
            if (res.rows.length > 0) {
                const row = res.rows[0];
                if (row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
                    return { valid: false };
                }
                return {
                    valid: true,
                    record: {
                        id: Number(row.id),
                        userId: Number(row.user_id),
                        expiresAt: row.expires_at
                    }
                };
            }
            return { valid: false };
        } catch (error) {
            if (db.isConnected) throw error;
        }

        const match = this.tokens.find(t => t.token_hash === tokenHash);
        if (!match || match.used_at || new Date(match.expires_at).getTime() <= Date.now()) {
            return { valid: false };
        }
        return {
            valid: true,
            record: {
                id: match.id,
                userId: Number(match.user_id),
                expiresAt: match.expires_at
            }
        };
    }

    async markUsed(tokenId) {
        const numericId = Number(tokenId);
        try {
            const res = await db.query(
                'UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1 AND used_at IS NULL;',
                [numericId]
            );
            if (res.rowCount > 0) return true;
        } catch (error) {
            if (db.isConnected) throw error;
        }

        const match = this.tokens.find(t => t.id === numericId && !t.used_at);
        if (!match) return false;
        match.used_at = new Date().toISOString();
        this._saveFallback();
        return true;
    }
}

module.exports = new PasswordResetModel();
module.exports.PasswordResetModel = PasswordResetModel;
