const events = require('../models/eventModel');
const { memberEvents } = require('../views/events');
const page = require('../views/workspacePage');
const readForm = require('../middleware/readForm');
const errorHandler = require('../middleware/errorHandler');

async function handleEvents(req, res, match) {
    try {
        if (match) {
            const { action } = await readForm(req);
            const result = await events.rsvp(Number(match[1]), req.session.userId, action);
            res.writeHead(303, { Location: '/events?result=' + result });
            return res.end();
        }
        const url = new URL(req.url, 'http://localhost');
        const history = url.pathname === '/events/history';
        const items = await events.list(req.session.userId);
        await page(req, res, history ? 'My Event History' : 'Events', memberEvents(items, req.session, url.searchParams.get('result'), history));
    } catch (error) {
        errorHandler(req, res, error);
    }
}

module.exports = handleEvents;
