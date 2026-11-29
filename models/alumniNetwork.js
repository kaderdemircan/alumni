const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const users = require('./userModel');
const file = path.join(__dirname, '..', 'data', 'member-requests.json');

function localRequests() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return [];
    }
}

function saveLocal(requests) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(requests, null, 2), 'utf8');
    fs.renameSync(file + '.tmp', file);
}

function tags(value) {
    if (typeof value !== 'string' || value.length > 500) throw new Error('Enter up to 500 characters per topic list.');
    return [...new Set(value.split(/[,\n]+/).map(item => item.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean))];
}

async function members() {
    const rows = db.isConnected ? (await db.query(`
        SELECT id, name, surname, role, networking_preferences, alumni_profile FROM users
        WHERE role IN ('alumni', 'student') AND status IS DISTINCT FROM 'inactive'
            AND alumni_verification IS DISTINCT FROM 'pending' AND password_hash IS NOT NULL ORDER BY name, id
    `)).rows : users.localNetworkMembers();
    return rows.map(user => ({
        id: Number(user.id), name: user.name + ' ' + user.surname, role: user.role,
        preferences: user.networking_preferences || {}, specialties: user.alumni_profile?.specialties || []
    }));
}

async function requestsFor(id) {
    if (!db.isConnected) return localRequests().filter(request => request.sender_id === id || request.recipient_id === id).reverse();
    const { rows } = await db.query(`SELECT id, sender_id, recipient_id, kind, status, message FROM member_requests
        WHERE sender_id = $1 OR recipient_id = $1 ORDER BY id DESC`, [id]);
    return rows.map(row => ({ ...row, id: Number(row.id), sender_id: Number(row.sender_id), recipient_id: Number(row.recipient_id) }));
}

async function network(id) {
    const [people, requests] = await Promise.all([members(), requestsFor(id)]);
    const me = people.find(member => member.id === id);
    if (!me) return null;
    const interests = new Set(me.preferences.interests || []);
    const suggestions = people.filter(member => member.id !== id && (member.role === 'alumni' || me.role === 'alumni'))
        .map(member => {
            const domain = [...new Set([...(member.preferences.expertise || []), ...member.specialties]
                .map(value => value.toLowerCase()))];
            const shared = domain.filter(value => interests.has(value));
            return { ...member, shared };
        })
        .sort((a, b) => b.shared.length - a.shared.length || a.name.localeCompare(b.name));
    return {
        me, suggestions,
        requests: requests.flatMap(request => {
            const other = people.find(member => member.id === (request.sender_id === id ? request.recipient_id : request.sender_id));
            return other ? [{ ...request, other }] : [];
        })
    };
}

async function send(sender, recipient, kind, message) {
    if (!Number.isSafeInteger(recipient) || recipient === sender || !['connection', 'mentorship'].includes(kind) ||
        typeof message !== 'string' || message.length > 500) throw new Error('Enter a valid recipient and message.');
    const people = await members();
    const from = people.find(person => person.id === sender);
    const to = people.find(person => person.id === recipient);
    if (!from || !to || (kind === 'mentorship' ? to.role !== 'alumni' || !to.preferences.mentor :
        from.role !== 'alumni' || to.role !== 'alumni')) {
        throw new Error('This member is unavailable for that request.');
    }
    if (db.isConnected) {
        const result = await db.query(`INSERT INTO member_requests (sender_id, recipient_id, kind, message)
            VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [sender, recipient, kind, message.trim()]);
        return result.rowCount === 1;
    }
    const requests = localRequests();
    const duplicate = requests.some(item => item.kind === kind && item.status !== 'declined' &&
        ((item.sender_id === sender && item.recipient_id === recipient) ||
            (kind === 'connection' && item.sender_id === recipient && item.recipient_id === sender)));
    if (duplicate) return false;
    requests.push({ id: (requests.at(-1)?.id || 0) + 1, sender_id: sender, recipient_id: recipient, kind, message: message.trim(), status: 'pending' });
    saveLocal(requests);
    return true;
}

async function respond(recipient, id, status) {
    if (!Number.isSafeInteger(id) || !['accepted', 'declined'].includes(status)) throw new Error('Invalid request response.');
    if (db.isConnected) {
        const result = await db.query(`UPDATE member_requests SET status=$1 WHERE id=$2 AND recipient_id=$3 AND status='pending'`, [status, id, recipient]);
        return result.rowCount === 1;
    }
    const requests = localRequests();
    const request = requests.find(item => item.id === id && item.recipient_id === recipient && item.status === 'pending');
    if (!request) return false;
    request.status = status;
    saveLocal(requests);
    return true;
}

module.exports = { tags, network, send, respond };
