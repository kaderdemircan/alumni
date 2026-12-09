const fs = require('fs');
const path = require('path');

module.exports = async function migrateDb(pool) {
    const directory = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(directory).filter(file =>
        /^\d{3}_.+\.sql$/.test(file) && file !== '003_seed_initial_data.sql'
    ).sort();

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(129028428, 1)');
        await client.query(`
            CREATE TABLE IF NOT EXISTS alumni_schema_migrations (
                filename TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `);
        const { rows } = await client.query('SELECT filename FROM alumni_schema_migrations');
        const applied = new Set(rows.map(row => row.filename));

        for (const file of files) {
            if (applied.has(file)) continue;
            await client.query(fs.readFileSync(path.join(directory, file), 'utf8'));
            await client.query('INSERT INTO alumni_schema_migrations (filename) VALUES ($1)', [file]);
            console.log(`Applied PostgreSQL migration ${file}`);
        }

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};
