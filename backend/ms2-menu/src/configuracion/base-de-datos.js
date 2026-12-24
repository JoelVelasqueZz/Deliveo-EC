const { Pool } = require('pg');
require('./entorno');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c TimeZone=${process.env.TZ}` });

pool.on('error', (err) => {
  console.error('Error en PostgreSQL:', err.message);
});

module.exports = pool;
