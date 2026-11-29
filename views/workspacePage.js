const fs = require('node:fs/promises');
const path = require('node:path');
const escapeHtml = require('./escapeHtml');
const renderNavigation = require('./renderNavigation');

async function workspacePage(req, res, title, content, status = 200) {
    const template = await fs.readFile(path.join(__dirname, 'workspace.html'), 'utf8');
    const labels = { TITLE: title, ROLE: 'Alumni Network', NAME: escapeHtml(req.session.name || 'guest'), CONTENT: content };
    const html = template.replace(/<!-- (TITLE|ROLE|NAME|CONTENT) -->/g, (_, key) => labels[key]);
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderNavigation(html, req));
}

module.exports = workspacePage;
