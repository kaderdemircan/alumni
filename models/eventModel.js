const fs = require('node:fs');
const path = require('node:path');
const db = require('../config/db');
const users = require('./userModel');

const store = path.join(__dirname, '..', 'data', 'events.json');
const eventTypes = { reunion: 'Alumni Reunion', career: 'Career Event', networking: 'Networking' };

function readLocal() {
    try {
        const data = JSON.parse(fs.readFileSync(store, 'utf8'));
        const memberIds = users.localMemberIds();
        data.attendees = data.attendees.filter(entry => memberIds.has(entry.user_id));
        return data;
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return { events: [], attendees: [] };
    }
}

function saveLocal(data) {
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store + '.tmp', JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(store + '.tmp', store);
}

async function withEvent(id, operation) {
    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        const { rows: [event] } = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [id]);
        const result = event ? await operation(client, event) : 'missing';
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

function parseEvent(body) {
    function text(key, max, required) {
        const value = body[key]?.trim() || '';
        if ((required && !value) || value.length > max) throw new Error('Check the event title, location, and description.');
        return value;
    }
    const scheduled = body.event_date || '';
    const date = new Date(scheduled + ':00+03:00');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduled) || !Number.isFinite(date.getTime()) ||
        new Date(date.getTime() + 10800000).toISOString().slice(0, 16) !== scheduled) {
        throw new Error('Enter a valid event date and time in Istanbul time.');
    }
    const capacity = body.capacity?.trim() || '';
    if (capacity && (!/^\d+$/.test(capacity) || Number(capacity) < 1 || Number(capacity) > 1000000)) {
        throw new Error('Capacity must be a whole number between 1 and 1,000,000.');
    }
    if (!Object.hasOwn(eventTypes, body.event_type)) throw new Error('Choose a valid event type.');
    return {
        title: text('title', 255, true), location: text('location', 255, true), description: text('description', 5000, false),
        event_type: body.event_type, event_date: date.toISOString(), capacity: capacity ? Number(capacity) : null
    };
}

const stats = `(SELECT COUNT(*)::int FROM event_attendees a WHERE a.event_id=e.id AND a.rsvp_status='attending') AS reserved,
               (SELECT COUNT(*)::int FROM event_attendees a WHERE a.event_id=e.id AND a.checked_in_at IS NOT NULL) AS checked_in`;

function localSummary(event, data, userId) {
    const attendees = data.attendees.filter(a => a.event_id === event.id);
    const own = attendees.find(a => a.user_id === userId);
    return { ...event, reserved: attendees.filter(a => a.rsvp_status === 'attending').length,
        checked_in: attendees.filter(a => a.checked_in_at).length,
        my_rsvp: own?.rsvp_status, my_checkin: own?.checked_in_at };
}

async function list(userId = null) {
    if (!db.isConnected) {
        const data = readLocal();
        return data.events.map(event => localSummary(event, data, userId))
            .sort((a, b) => a.event_date.localeCompare(b.event_date));
    }
    const { rows } = await db.query(`SELECT e.*, ${stats}, own.rsvp_status AS my_rsvp, own.checked_in_at AS my_checkin
        FROM events e LEFT JOIN event_attendees own ON own.event_id=e.id AND own.user_id=$1
        ORDER BY e.event_date, e.id`, [userId]);
    return rows;
}

async function save(id, organizer, details) {
    const dataValues = [details.title, details.description, details.event_type, details.location, details.event_date, details.capacity];
    if (!db.isConnected) {
        const data = readLocal();
        if (!id) {
            data.events.push({ id: (data.events.at(-1)?.id || 0) + 1, organizer_id: organizer, ...details });
        } else {
            const event = data.events.find(item => item.id === id);
            if (!event) return 'missing';
            if (details.capacity !== null && localSummary(event, data).reserved > details.capacity) return 'capacity';
            Object.assign(event, details);
        }
        saveLocal(data);
        return 'saved';
    }
    if (!id) {
        await db.query(`INSERT INTO events (title,description,event_type,location,event_date,capacity,organizer_id)
            VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...dataValues, organizer]);
        return 'saved';
    }
    return withEvent(id, async (client) => {
        const { rows: [count] } = await client.query("SELECT COUNT(*)::int AS reserved FROM event_attendees WHERE event_id=$1 AND rsvp_status='attending'", [id]);
        if (details.capacity !== null && count.reserved > details.capacity) return 'capacity';
        await client.query(`UPDATE events SET title=$1,description=$2,event_type=$3,location=$4,event_date=$5,capacity=$6 WHERE id=$7`, [...dataValues, id]);
        return 'saved';
    });
}

function rsvpResult(event, existing, action, reserved) {
    if (Date.parse(event.event_date) <= Date.now()) return 'closed';
    if (action === 'cancel') return existing?.rsvp_status === 'attending' && !existing.checked_in_at ? 'cancelled' : 'unchanged';
    if (existing?.rsvp_status === 'attending') return 'unchanged';
    return event.capacity !== null && reserved >= event.capacity ? 'full' : 'registered';
}

async function rsvp(id, userId, action) {
    if (!['register', 'cancel'].includes(action)) return 'invalid';
    if (!db.isConnected) {
        const data = readLocal();
        const event = data.events.find(item => item.id === id);
        if (!event) return 'missing';
        const existing = data.attendees.find(item => item.event_id === id && item.user_id === userId);
        const result = rsvpResult(event, existing, action, localSummary(event, data).reserved);
        if (result === 'registered') {
            const entry = { event_id: id, user_id: userId, rsvp_status: 'attending', registered_at: new Date().toISOString() };
            if (existing) Object.assign(existing, entry);
            else data.attendees.push(entry);
        } else if (result === 'cancelled') existing.rsvp_status = 'cancelled';
        else return result;
        saveLocal(data);
        return result;
    }
    return withEvent(id, async (client, event) => {
        const { rows: [existing] } = await client.query('SELECT rsvp_status, checked_in_at FROM event_attendees WHERE event_id=$1 AND user_id=$2', [id, userId]);
        const { rows: [count] } = await client.query("SELECT COUNT(*)::int AS reserved FROM event_attendees WHERE event_id=$1 AND rsvp_status='attending'", [id]);
        const result = rsvpResult(event, existing, action, count.reserved);
        if (result === 'registered') {
            await client.query(`INSERT INTO event_attendees (event_id,user_id,rsvp_status) VALUES ($1,$2,'attending')
                ON CONFLICT (event_id,user_id) DO UPDATE SET rsvp_status='attending', registered_at=NOW()`, [id, userId]);
        }
        if (result === 'cancelled') {
            await client.query("UPDATE event_attendees SET rsvp_status='cancelled' WHERE event_id=$1 AND user_id=$2", [id, userId]);
        }
        return result;
    });
}

async function roster(id) {
    if (db.isConnected) {
        const { rows } = await db.query(`SELECT a.*, u.name, u.surname FROM event_attendees a
            JOIN users u ON u.id=a.user_id WHERE a.event_id=$1 ORDER BY a.registered_at, a.user_id`, [id]);
        return rows;
    }
    const members = new Map((await users.getAll()).map(user => [user.id, user]));
    return readLocal().attendees.filter(a => a.event_id === id && members.has(a.user_id))
        .map(a => ({ ...a, name: members.get(a.user_id).name, surname: members.get(a.user_id).surname }));
}

async function markAttendance(id, userId, action) {
    if (!['check-in', 'undo', 'cancel'].includes(action)) return 'invalid';
    function allowed(event, attendee) {
        if (!attendee || attendee.rsvp_status !== 'attending') return false;
        if (action === 'check-in') return !attendee.checked_in_at && Date.parse(event.event_date) <= Date.now();
        if (action === 'undo') return !!attendee.checked_in_at;
        return !attendee.checked_in_at;
    }
    if (!db.isConnected) {
        const data = readLocal();
        const event = data.events.find(e => e.id === id);
        const attendee = data.attendees.find(a => a.event_id === id && a.user_id === userId);
        if (!event || !allowed(event, attendee)) return 'unchanged';
        if (action === 'cancel') attendee.rsvp_status = 'cancelled';
        else attendee.checked_in_at = action === 'check-in' ? new Date().toISOString() : null;
        saveLocal(data);
        return 'saved';
    }
    return withEvent(id, async (client, event) => {
        const { rows: [attendee] } = await client.query('SELECT * FROM event_attendees WHERE event_id=$1 AND user_id=$2', [id, userId]);
        if (!allowed(event, attendee)) return 'unchanged';
        const change = action === 'cancel' ? "rsvp_status='cancelled'" : action === 'undo' ? 'checked_in_at=NULL' : 'checked_in_at=NOW()';
        await client.query(`UPDATE event_attendees SET ${change} WHERE event_id=$1 AND user_id=$2`, [id, userId]);
        return 'saved';
    });
}

module.exports = { eventTypes, parseEvent, list, save, rsvp, roster, markAttendance };
