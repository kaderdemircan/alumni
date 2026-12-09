/**
 * Web User Routes
 * 
 * Maps HTTP requests on /users to UserController methods.
 * 
 * CRUD Route Map:
 *   GET    /users              → UserController.getAll()    - List all alumni
 *   POST   /users              → UserController.create()    - Create new alumni
 *   GET    /users/:id          → UserController.getById()   - View single alumni
 *   GET    /users/:id/edit     → UserController.edit()      - Render edit form
 *   POST   /users/:id/edit     → UserController.update()    - Process edit form
 *   POST   /users/:id/delete   → UserController.delete()    - Delete via form POST
 *   PUT    /users/:id          → UserController.put()       - Full update (API-style)
 *   PATCH  /users/:id          → UserController.patch()     - Partial update (API-style)
 *   DELETE /users/:id          → UserController.delete()    - Delete (API-style)
 */

const { workspace } = require('../config/roles');
const handleEvents = require('../controllers/eventController');
const handleCareerNetwork = require('../controllers/careerNetworkController');
const UserController = require('../controllers/userController');

/**
 * Router handler for /users Web UI endpoints
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 * @returns {boolean} true if request was handled, false otherwise
 */
function handleUserRoutes(req, res) {
    const url = req.url.split('?')[0]; // Strip query string for matching
    const method = req.method;
    const rsvp = url.match(/^\/events\/(\d+)\/rsvp$/);
    if ((method === 'GET' && ['/events', '/events/history'].includes(url)) || (method === 'POST' && rsvp)) {
        handleEvents(req, res, method === 'POST' ? rsvp : null);
        return true;
    }
    if (['/career', '/mentorship'].includes(url) && (method === 'GET' || method === 'POST')) {
        handleCareerNetwork(req, res, url);
        return true;
    }
    if (url === '/api/auth/session' && method === 'GET') {
        const { isLoggedIn, role } = req.session;
        const page = req.session.pendingAlumni ? { path: '/profile', title: 'My Profile' } : workspace(role);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(isLoggedIn ? { isLoggedIn, role, path: page.path, title: page.title } : { isLoggedIn }));
        return true;
    }
    if (url === '/student' && method === 'GET') {
        res.writeHead(303, { Location: '/' });
        res.end();
        return true;
    }
    const hubs = { '/alumni-hub': 'alumni', '/staff': 'staff' };
    if (method === 'GET' && Object.hasOwn(hubs, url)) {
        UserController.workspace(req, res, hubs[url]);
        return true;
    }

    // GET /login - Render Login Page
    if (url === '/login' && method === 'GET') {
        UserController.renderLogin(req, res);
        return true;
    }

    // POST /login - Process login form
    if (url === '/login' && method === 'POST') {
        UserController.handleLogin(req, res);
        return true;
    }

    // POST /logout - Clear session and redirect home
    if (url === '/logout' && method === 'POST') {
        UserController.handleLogout(req, res);
        return true;
    }

    // GET /forgot-password & POST /forgot-password
    if (url === '/forgot-password' && method === 'GET') {
        UserController.renderForgotPassword(req, res);
        return true;
    }
    if (url === '/forgot-password' && method === 'POST') {
        UserController.handleForgotPassword(req, res);
        return true;
    }

    // GET /reset-password & POST /reset-password
    if (url === '/reset-password' && method === 'GET') {
        UserController.renderResetPassword(req, res);
        return true;
    }
    if (url === '/reset-password' && method === 'POST') {
        UserController.handleResetPassword(req, res);
        return true;
    }

    if (url === '/profile/edit' && (method === 'GET' || method === 'POST')) {
        UserController.editAlumniProfile(req, res);
        return true;
    }

    // GET /profile - View own profile (requires login)
    if (url === '/profile' && method === 'GET') {
        UserController.workspace(req, res);
        return true;
    }

    // GET /register - Render Registration Page (HTML)
    if (url === '/register' && method === 'GET') {
        UserController.renderRegister(req, res);
        return true;
    }

    // POST /register - Process registration web form submission
    if (url === '/register' && method === 'POST') {
        UserController.handleRegister(req, res);
        return true;
    }

    // GET /users - View Layer: Render alumni directory & registration form (HTML)
    if ((req.url === '/users' || req.url.startsWith('/users?')) && method === 'GET') {
        UserController.getAll(req, res);
        return true;
    }

    // POST /users - Create new alumni member via web form
    if (url === '/users' && method === 'POST') {
        UserController.create(req, res);
        return true;
    }

    // GET /users/:id/edit - Render edit form for a specific alumni member
    const editGetMatch = url.match(/^\/users\/(\d+)\/edit$/);
    if (editGetMatch && method === 'GET') {
        UserController.edit(req, res, editGetMatch[1]);
        return true;
    }

    // POST /users/:id/edit - Process edit form submission (update)
    const editPostMatch = url.match(/^\/users\/(\d+)\/edit$/);
    if (editPostMatch && method === 'POST') {
        UserController.update(req, res, editPostMatch[1]);
        return true;
    }

    // POST /users/:id/delete - Delete alumni member via web form POST
    const deletePostMatch = url.match(/^\/users\/(\d+)\/delete$/);
    if (deletePostMatch && method === 'POST') {
        UserController.delete(req, res, deletePostMatch[1]);
        return true;
    }

    // GET /users/:id - View alumni member profile (HTML)
    if (url.startsWith('/users/') && method === 'GET') {
        const id = url.split('/')[2];
        UserController.getById(req, res, id);
        return true;
    }

    // PUT /users/:id - Full update of alumni member (API-style)
    if (url.startsWith('/users/') && method === 'PUT') {
        const id = url.split('/')[2];
        UserController.put(req, res, id);
        return true;
    }

    // PATCH /users/:id - Partial update of alumni member (API-style)
    if (url.startsWith('/users/') && method === 'PATCH') {
        const id = url.split('/')[2];
        UserController.patch(req, res, id);
        return true;
    }

    // DELETE /users/:id - Delete alumni member (API-style)
    if (url.startsWith('/users/') && method === 'DELETE') {
        const id = url.split('/')[2];
        UserController.delete(req, res, id);
        return true;
    }

    return false;
}

module.exports = handleUserRoutes;
