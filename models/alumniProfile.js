const db = require('../config/db');
const { readAlumniFields } = require('./alumniAnalytics');
const { history } = require('./alumniCareer');

const degrees = ['Bachelor', 'Master', 'PhD'];

function safeLink(value) {
    if (!value || typeof value !== 'string') return '';
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch {
        return '';
    }
}

function parseProfile(body) {
    if (!body || typeof body !== 'object') throw new Error('Enter valid profile details.');
    function text(key, size) {
        const value = body[key] ?? '';
        if (typeof value !== 'string' || value.length > size) {
            throw new Error('One or more profile fields exceed the allowed length.');
        }
        return value.trim();
    }
    function list(key, separator, size) {
        return [...new Set(text(key, size).split(separator).map(value => value.trim()).filter(Boolean))];
    }
    function link(key, label) {
        const value = text(key, 500);
        const url = safeLink(value);
        if (value && !url) throw new Error(`${label} must be a valid HTTP or HTTPS address.`);
        return url;
    }
    const degree = text('degree', 50);
    if (degree && !degrees.includes(degree)) throw new Error('Choose a valid degree.');
    const linkedin = link('linkedin', 'LinkedIn');
    if (linkedin && !/(^|\.)linkedin\.com$/i.test(new URL(linkedin).hostname)) {
        throw new Error('Enter a linkedin.com address for LinkedIn.');
    }
    const academic = { faculty: text('faculty', 150), department: text('department', 150), graduation_year: text('graduation_year', 4) };
    return {
        ...readAlumniFields(academic),
        alumni_profile: {
            university: text('university', 150), degree, company: text('company', 150), position: text('position', 150),
            previous: list('previous', /\r?\n/, 4000), skills: list('skills', /[,\r\n]+/, 1000),
            specialties: list('specialties', /[,\r\n]+/, 1000), linkedin, portfolio: link('portfolio', 'Portfolio')
        }
    };
}

async function loadProfile(user) {
    const saved = user.alumni_profile;
    if (saved || !db.isConnected) {
        const dated = await history(user);
        const current = dated.find(entry => entry.is_current);
        return {
            ...user, ...saved,
            ...(dated.length && { company: current?.company_name, position: current?.position_title })
        };
    }

    const { rows: [tables] } = await db.query(`
        SELECT to_regclass('academic_records') IS NOT NULL AS academic,
               to_regclass('work_experiences') IS NOT NULL AS work,
               to_regclass('alumni_skills') IS NOT NULL AND to_regclass('skills') IS NOT NULL AS skills
    `);
    const [academic, work, skills] = await Promise.all([
        tables.academic ? db.query(`SELECT degree_level, faculty, department, graduation_year
            FROM academic_records WHERE user_id = $1 ORDER BY graduation_year DESC, id DESC LIMIT 1`, [user.id]) : null,
        tables.work ? db.query(`SELECT company_name, position_title, is_current,
            TO_CHAR(start_date, 'YYYY-MM') AS started, TO_CHAR(end_date, 'YYYY-MM') AS ended
            FROM work_experiences WHERE user_id = $1 ORDER BY start_date DESC, id DESC`, [user.id]) : null,
        tables.skills ? db.query(`SELECT s.name FROM skills s JOIN alumni_skills a ON a.skill_id = s.id
            WHERE a.user_id = $1 ORDER BY s.name`, [user.id]) : null
    ]);
    const education = academic?.rows[0];
    const current = work?.rows.find(entry => entry.is_current);
    const degree = education?.degree_level;
    return {
        ...user,
        faculty: user.faculty || education?.faculty,
        department: user.department || education?.department,
        graduation_year: user.graduation_year || education?.graduation_year,
        degree: degrees.find(option => option.toLowerCase() === degree?.toLowerCase()) || degree,
        company: current?.company_name,
        position: current?.position_title,
        previous: work?.rows.filter(entry => !entry.is_current)
            .map(entry => `${entry.position_title} at ${entry.company_name} (${entry.started}${entry.ended ? ' – ' + entry.ended : ''})`),
        skills: skills?.rows.map(skill => skill.name)
    };
}

module.exports = { degrees, safeLink, parseProfile, loadProfile };
