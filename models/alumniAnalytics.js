const db = require('../config/db');

const employmentStatuses = ['employed', 'seeking', 'unemployed'];

function readAlumniFields(data) {
    const maxYear = new Date().getUTCFullYear();
    const year = data.graduation_year;
    const fields = {};
    if (year !== undefined) {
        if (year !== '' && year !== null && (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > maxYear)) {
            throw new Error(`Graduation year must be between 1900 and ${maxYear}.`);
        }
        fields.graduation_year = year ? Number(year) : null;
    }
    for (const [field, limit] of [['faculty', 150], ['department', 150], ['country', 100]]) {
        const value = data[field];
        if (value === undefined) continue;
        if (value !== null && (typeof value !== 'string' || value.trim().length > limit)) {
            throw new Error(`${field.charAt(0).toUpperCase() + field.slice(1)} must be at most ${limit} characters.`);
        }
        fields[field] = value?.trim() || null;
    }
    if (data.employment_status !== undefined) {
        if (data.employment_status && !employmentStatuses.includes(data.employment_status)) {
            throw new Error('Choose a valid employment status.');
        }
        fields.employment_status = data.employment_status || null;
    }
    return fields;
}

async function loadAlumni() {
    try {
        const { rows: [tables] } = await db.query(`
            SELECT to_regclass('academic_records') IS NOT NULL AS academic,
                   to_regclass('work_experiences') IS NOT NULL AS work
        `);
        const academicFields = tables.academic
            ? 'COALESCE(u.graduation_year, a.graduation_year) AS graduation_year, COALESCE(u.faculty, a.faculty) AS faculty, COALESCE(u.department, a.department) AS department'
            : 'u.graduation_year, u.faculty, u.department';
        const academicJoin = tables.academic ? `
            LEFT JOIN LATERAL (
                SELECT graduation_year, faculty, department FROM academic_records
                WHERE user_id = u.id ORDER BY graduation_year DESC, id DESC LIMIT 1
            ) a ON TRUE` : '';
        const employment = tables.work ? `
            COALESCE(u.employment_status, CASE WHEN EXISTS (
                SELECT 1 FROM work_experiences w WHERE w.user_id = u.id AND w.is_current
            ) THEN 'employed' END)` : 'u.employment_status';
        const { rows } = await db.query(`
            SELECT ${academicFields}, ${employment} AS employment_status, u.city, u.country
            FROM users u ${academicJoin}
            WHERE u.role = 'alumni' AND u.alumni_verification IS DISTINCT FROM 'pending'
        `);
        return rows;
    } catch (error) {
        if (db.isConnected) throw error;
        const local = await require('./userModel').getAll({ includePending: false });
        return local.filter(user => (user.role || 'alumni') === 'alumni');
    }
}

function distribution(records, key, compare) {
    const counts = new Map();
    for (const record of records) {
        const label = String(record[key] ?? '').trim().replace(/\s+/g, ' ');
        if (!label) continue;
        const id = label.toLowerCase();
        const bucket = counts.get(id) || { label, count: 0 };
        bucket.count++;
        counts.set(id, bucket);
    }
    const values = [...counts.values()].sort(compare || ((a, b) => b.count - a.count || a.label.localeCompare(b.label)));
    return { values, missing: records.length - values.reduce((sum, item) => sum + item.count, 0) };
}

async function getAnalytics() {
    const alumni = await loadAlumni();
    const employment = employmentStatuses.map(label => ({
        label,
        count: alumni.filter(user => user.employment_status === label).length
    }));
    return {
        total: alumni.length,
        graduation: distribution(alumni, 'graduation_year', (a, b) => Number(b.label) - Number(a.label)),
        departments: distribution(alumni, 'department'),
        faculties: distribution(alumni, 'faculty'),
        cities: distribution(alumni, 'city'),
        countries: distribution(alumni, 'country'),
        employment: { values: employment, missing: alumni.length - employment.reduce((sum, item) => sum + item.count, 0) }
    };
}

module.exports = { getAnalytics, readAlumniFields };
