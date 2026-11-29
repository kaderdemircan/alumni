const db = require('../config/db');
const users = require('./userModel');

const statuses = { employed: 'Employed', seeking: 'Looking for Work', unemployed: 'Unemployed and Not Looking' };
const today = () => new Date().toISOString().slice(0, 10);

function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Enter a valid date.');
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value || value > today()) {
        throw new Error('Enter a valid date that is today or earlier.');
    }
    return value;
}

function parseCareer(body) {
    if (body.action === 'status') {
        if (!Object.hasOwn(statuses, body.status)) throw new Error('Choose an employment status.');
        return { status: body.status, effective: date(body.effective) };
    }
    if (!['current', 'past'].includes(body.action)) throw new Error('Choose a career action.');
    const text = (key, max) => {
        const value = body[key];
        if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
            throw new Error('Enter a valid company, position and industry.');
        }
        return value.trim();
    };
    const start = date(body.start_date);
    const current = body.action === 'current';
    const end = current ? null : date(body.end_date);
    if (end && end < start) throw new Error('The end date must be on or after the start date.');
    return {
        status: current ? 'employed' : undefined, effective: start,
        entry: { company_name: text('company', 200), position_title: text('position', 150), industry: text('industry', 100), start_date: start, end_date: end, is_current: current }
    };
}

const columns = `id, user_id, company_name, position_title, industry, is_current,
    TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date`;

function checkTimeline(current, change) {
    if (current.some(entry => entry.start_date > change.effective)) {
        throw new Error('The change date cannot precede a current role’s start date.');
    }
}

async function updateCareer(id, change) {
    const closeCurrent = change.entry?.is_current || (change.status && change.status !== 'employed');
    if (!db.isConnected) {
        return users.updateLocalCareer(id, change, closeCurrent, checkTimeline);
    }
    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'alumni' FOR UPDATE", [id]);
        if (!rows.length) {
            await client.query('ROLLBACK');
            return false;
        }
        if (closeCurrent) {
            const current = await client.query(`SELECT ${columns} FROM work_experiences WHERE user_id = $1 AND is_current`, [id]);
            checkTimeline(current.rows, change);
            await client.query('UPDATE work_experiences SET is_current = FALSE, end_date = $2 WHERE user_id = $1 AND is_current', [id, change.effective]);
        }
        if (change.entry) {
            const e = change.entry;
            await client.query(`INSERT INTO work_experiences
                (user_id, company_name, position_title, industry, start_date, end_date, is_current)
                VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [id, e.company_name, e.position_title, e.industry, e.start_date, e.end_date, e.is_current]);
        }
        if (change.status) await client.query('UPDATE users SET employment_status = $2, updated_at = NOW() WHERE id = $1', [id, change.status]);
        await client.query('COMMIT');
        return true;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

async function history(user) {
    if (!db.isConnected) return [...(user.career_history || [])].sort((a, b) => b.start_date.localeCompare(a.start_date));
    const { rows } = await db.query(`SELECT ${columns} FROM work_experiences WHERE user_id = $1 ORDER BY start_date DESC, id DESC`, [user.id]);
    return rows;
}

async function report() {
    let members, entries;
    if (db.isConnected) {
        const [alumni, roles] = await Promise.all([
            db.query(`SELECT id, name, surname, employment_status FROM users
                WHERE role = 'alumni' AND alumni_verification IS DISTINCT FROM 'pending'`),
            db.query(`SELECT ${columns} FROM work_experiences
                WHERE user_id IN (SELECT id FROM users WHERE role = 'alumni'
                    AND alumni_verification IS DISTINCT FROM 'pending')`)
        ]);
        members = alumni.rows;
        entries = roles.rows;
    } else {
        members = users.localCareerMembers();
        entries = members.flatMap(member => (member.career_history || []).map(entry => ({ ...entry, user_id: member.id })));
    }
    const groups = new Map();
    for (const entry of entries) {
        const id = String(entry.user_id);
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(entry);
    }
    return members.map(member => {
        const roles = (groups.get(String(member.id)) || []).sort((a, b) => b.start_date.localeCompare(a.start_date));
        return { ...member, roles, current: roles.find(entry => entry.is_current) };
    });
}

module.exports = { statuses, today, parseCareer, updateCareer, history, report };
