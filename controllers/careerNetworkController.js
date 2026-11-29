const users = require('../models/userModel');
const careerModel = require('../models/alumniCareer');
const networkModel = require('../models/alumniNetwork');
const { career, mentorship } = require('../views/careerNetwork');
const page = require('../views/workspacePage');
const readForm = require('../middleware/readForm');
const errorHandler = require('../middleware/errorHandler');

async function changeNetwork(session, body) {
    if (body.action === 'preferences') {
        const alumni = session.role === 'alumni';
        const saved = await users.updateAccount(session.userId, {
            networking_preferences: {
                interests: networkModel.tags(body.interests ?? ''),
                expertise: alumni ? networkModel.tags(body.expertise ?? '') : [],
                mentor: alumni && body.mentor === 'yes'
            }
        });
        return saved ? 'saved' : 'unavailable';
    }
    if (body.action === 'send') {
        if (body.kind === 'mentorship' && !body.message?.trim()) throw new Error('Describe what you would like help with.');
        const sent = await networkModel.send(session.userId, Number(body.recipient), body.kind, body.message ?? '');
        return sent ? 'sent' : 'unavailable';
    }
    if (body.action === 'respond') {
        const updated = await networkModel.respond(session.userId, Number(body.request), body.status);
        return updated ? 'saved' : 'unavailable';
    }
    throw new Error('Choose a valid action.');
}

const messages = { saved: 'Your changes were saved.', sent: 'Request sent.', unavailable: 'This action is no longer available.' };

async function handleCareerNetwork(req, res, route) {
    try {
        const isCareer = route === '/career';
        const session = req.session;
        if (!isCareer && (!session.isLoggedIn || !['alumni', 'student'].includes(session.role) || session.pendingAlumni)) {
            return await page(req, res, 'Networking & Mentorship', session.isLoggedIn
                ? '<p>Mentorship is available to students and approved alumni.</p>'
                : '<p>Connect with alumni and apply for mentorship based on your interests.</p><a class="alumni-action" href="/login">Sign In</a>');
        }
        const user = isCareer ? await users.getById(session.userId, { includeCareer: true }) : null;
        if (isCareer && user?.role !== 'alumni') return await page(req, res, 'Career Tracking', '<p>Career tracking is available to alumni.</p>', 403);

        let invalid = '';
        if (req.method === 'POST') {
            try {
                const body = await readForm(req);
                const result = isCareer
                    ? await careerModel.updateCareer(user.id, careerModel.parseCareer(body)) ? 'saved' : 'unavailable'
                    : await changeNetwork(session, body);
                res.writeHead(303, { Location: route + '?result=' + result });
                return res.end();
            } catch (error) {
                invalid = error.message;
            }
        }
        const result = new URL(req.url, 'http://localhost').searchParams.get('result');
        const message = invalid || (Object.hasOwn(messages, result) ? messages[result] : '');
        if (isCareer) {
            return await page(req, res, 'Career Tracking', career(user, await careerModel.history(user), message, invalid), invalid ? 400 : 200);
        }
        const network = await networkModel.network(session.userId);
        if (!network) return await page(req, res, 'Networking & Mentorship', '<p>This account is unavailable for networking.</p>', 403);
        return await page(req, res, 'Networking & Mentorship', mentorship(network, message, invalid), invalid ? 400 : 200);
    } catch (error) {
        errorHandler(req, res, error);
    }
}

module.exports = handleCareerNetwork;
