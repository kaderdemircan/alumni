/**
 * ApiUserController
 * 
 * Handles RESTful API requests for User/Alumni resources.
 * Communicates directly with UserModel and returns structured JSON responses
 * with standard HTTP status codes.
 */

const UserModel = require('../models/userModel');
const PasswordResetModel = require('../models/passwordResetModel');
const mailService = require('../services/mailService');

/**
 * Helper to parse JSON request body
 * @param {import('http').IncomingMessage} req
 * @returns {Promise<Object>}
 */
function parseJsonBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });
        req.on('end', () => {
            if (!body || body.trim() === '') {
                return resolve({});
            }
            try {
                resolve(JSON.parse(body));
            } catch (err) {
                reject(new Error('Invalid JSON payload'));
            }
        });
        req.on('error', err => reject(err));
    });
}

/**
 * Helper to send JSON responses
 * @param {import('http').ServerResponse} res
 * @param {number} statusCode
 * @param {Object} data
 */
function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

class ApiUserController {
    /**
     * GET /api/users
     * Retrieve all users
     */
    async getAll(req, res) {
        try {
            const users = await UserModel.getAll({ includePending: req.session.role === 'admin' });
            sendJson(res, 200, users);
        } catch (error) {
            sendJson(res, 500, { error: 'Internal server error' });
        }
    }

    /**
     * GET /api/users/:id
     * Retrieve a single user by ID
     */
    async getById(req, res, id) {
        const numericId = parseInt(id, 10);
        if (isNaN(numericId)) {
            return sendJson(res, 400, { error: 'Invalid user ID' });
        }

        const user = await UserModel.getById(numericId, { includePending: req.session.role === 'admin' });
        if (!user) {
            return sendJson(res, 404, { error: 'User not found' });
        }

        sendJson(res, 200, user);
    }

    /**
     * POST /api/register or POST /api/auth/register
     * Register a new user account with email, password, profile, and role
     */
    async register(req, res) {
        try {
            const body = await parseJsonBody(req);
            const result = await UserModel.register(body);

            if (!result.success) {
                const statusCode = result.error && result.error.includes('already exists') ? 409 : 400;
                return sendJson(res, statusCode, { error: result.error });
            }

            let mailResult = null;
            try {
                mailResult = await mailService.sendRegistrationEmail(result.user);
            } catch (mailError) {
                console.warn('[ApiUserController] Registration mail warning:', mailError.message);
            }

            sendJson(res, 201, {
                message: 'User registered successfully',
                user: result.user,
                emailNotification: mailResult ? { delivered: mailResult.delivered, simulated: Boolean(mailResult.simulated) } : null
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * POST /api/users
     * Create a new user
     */
    async create(req, res) {
        try {
            const body = await parseJsonBody(req);
            const result = await UserModel.create(body);

            if (!result.success) {
                return sendJson(res, 400, { error: result.error });
            }

            sendJson(res, 201, {
                message: 'User created successfully',
                user: result.user
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * PUT /api/users/:id
     * Full update of an existing user
     */
    async update(req, res, id) {
        const numericId = parseInt(id, 10);
        if (isNaN(numericId)) {
            return sendJson(res, 400, { error: 'Invalid user ID' });
        }

        try {
            const body = await parseJsonBody(req);
            const result = await UserModel.update(numericId, body);

            if (!result.success) {
                const statusCode = result.notFound ? 404 : 400;
                return sendJson(res, statusCode, { error: result.error });
            }

            sendJson(res, 200, {
                message: 'User updated successfully',
                user: result.user
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * PATCH /api/users/:id
     * Partial update of an existing user
     */
    async patch(req, res, id) {
        const numericId = parseInt(id, 10);
        if (isNaN(numericId)) {
            return sendJson(res, 400, { error: 'Invalid user ID' });
        }

        try {
            const body = await parseJsonBody(req);
            const result = await UserModel.patch(numericId, body);

            if (!result.success) {
                const statusCode = result.notFound ? 404 : 400;
                return sendJson(res, statusCode, { error: result.error });
            }

            sendJson(res, 200, {
                message: 'User updated successfully',
                user: result.user
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * DELETE /api/users/:id
     * Remove a user by ID
     */
    async delete(req, res, id) {
        const numericId = parseInt(id, 10);
        if (isNaN(numericId)) {
            return sendJson(res, 400, { error: 'Invalid user ID' });
        }

        const result = await UserModel.delete(numericId);
        if (!result.success) {
            const statusCode = result.notFound ? 404 : 400;
            return sendJson(res, statusCode, { error: result.error });
        }

        sendJson(res, 200, {
            message: 'User deleted successfully',
            user: result.user
        });
    }

    // =========================================================================
    // NESTED ROUTES (/api/users/:userId/applications, /skills)
    // =========================================================================

    /**
     * GET /api/users/:userId/applications
     * Nested: List all job applications submitted by this user
     */
    async getUserApplications(req, res, userId) {
        const numericId = parseInt(userId, 10);
        if (isNaN(numericId)) return sendJson(res, 400, { error: 'Invalid user ID' });

        try {
            const user = await UserModel.getById(numericId, { includePending: req.session.role === 'admin' });
            if (!user) return sendJson(res, 404, { error: 'User not found' });

            const applications = await UserModel.getJobApplications(numericId);
            sendJson(res, 200, {
                user_id: numericId,
                user_name: `${user.name} ${user.surname}`,
                total_applications: applications.length,
                applications
            });
        } catch (error) {
            sendJson(res, 500, { error: error.message });
        }
    }

    /**
     * POST /api/users/:userId/applications
     * Nested: Submit a job application by this user (auto-binding user_id)
     */
    async submitUserApplication(req, res, userId) {
        const numericId = parseInt(userId, 10);
        if (isNaN(numericId)) return sendJson(res, 400, { error: 'Invalid user ID' });

        try {
            const user = await UserModel.getById(numericId, { includePending: req.session.role === 'admin' });
            if (!user) return sendJson(res, 404, { error: 'User not found' });

            const body = await parseJsonBody(req);
            body.user_id = numericId;

            const JobApplicationModel = require('../models/jobApplicationModel');
            const result = await JobApplicationModel.create(body);

            if (!result.success) {
                const statusCode = result.duplicate ? 409 : 400;
                return sendJson(res, statusCode, { error: result.error });
            }

            sendJson(res, 201, {
                message: 'Job application submitted successfully under user',
                application: result.application
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * GET /api/users/:userId/skills
     * Nested: List all skills associated with this user
     */
    async getUserSkills(req, res, userId) {
        const numericId = parseInt(userId, 10);
        if (isNaN(numericId)) return sendJson(res, 400, { error: 'Invalid user ID' });

        try {
            const user = await UserModel.getById(numericId, { includePending: req.session.role === 'admin' });
            if (!user) return sendJson(res, 404, { error: 'User not found' });

            const skills = await UserModel.getSkills(numericId);
            sendJson(res, 200, skills);
        } catch (error) {
            sendJson(res, 500, { error: error.message });
        }
    }

    /**
     * POST /api/auth/forgot-password
     * Request a password reset link via email (Mailtrap outbound service)
     */
    async forgotPassword(req, res) {
        try {
            const body = await parseJsonBody(req);
            const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return sendJson(res, 400, { error: 'Please provide a valid email address' });
            }

            const user = await UserModel.findByEmail(email);
            if (user && user.status !== 'inactive') {
                const token = await PasswordResetModel.createToken(user.id, 30);
                const resetUrl = `${mailService.getConfig().baseUrl}/reset-password?token=${encodeURIComponent(token.rawToken)}`;
                await mailService.sendPasswordResetEmail(user, resetUrl, token.expiresMinutes);
            }

            sendJson(res, 200, {
                success: true,
                message: 'If an active account exists for that email address, a password reset link has been sent.'
            });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    /**
     * POST /api/auth/reset-password
     * Verify reset token and update account password
     */
    async resetPassword(req, res) {
        try {
            const body = await parseJsonBody(req);
            const token = typeof body?.token === 'string' ? body.token.trim() : '';
            const password = typeof body?.password === 'string' ? body.password : '';
            const confirmPassword = body?.confirmPassword !== undefined ? String(body.confirmPassword) : null;

            const check = await PasswordResetModel.verifyToken(token);
            if (!check.valid) {
                return sendJson(res, 400, { error: 'Password reset token is invalid or expired' });
            }
            if (!password || password.length < 6 || password.length > 256) {
                return sendJson(res, 400, { error: 'Password must be between 6 and 256 characters long' });
            }
            if (confirmPassword !== null && confirmPassword !== password) {
                return sendJson(res, 400, { error: 'Passwords do not match' });
            }

            const updated = await UserModel.updateAccount(check.record.userId, {
                password_hash: UserModel.hashPassword(password)
            });
            if (!updated) {
                return sendJson(res, 404, { error: 'User account not found' });
            }

            await PasswordResetModel.markUsed(check.record.id);
            sendJson(res, 200, { success: true, message: 'Password has been reset successfully' });
        } catch (error) {
            sendJson(res, 400, { error: error.message || 'Invalid JSON payload' });
        }
    }

    // Common aliases for flexibility
    getUsers(req, res) { return this.getAll(req, res); }
    getUserById(req, res, id) { return this.getById(req, res, id); }
    createUser(req, res) { return this.create(req, res); }
    updateUser(req, res, id) { return this.update(req, res, id); }
    patchUser(req, res, id) { return this.patch(req, res, id); }
    deleteUser(req, res, id) { return this.delete(req, res, id); }
}

const apiUserControllerInstance = new ApiUserController();
module.exports = apiUserControllerInstance;
module.exports.ApiUserController = ApiUserController;
