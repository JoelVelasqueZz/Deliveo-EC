const { Pool } = require('pg');
require('./entorno');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on('error', (err) => {
  console.error('Error en PostgreSQL:', err.message);
});

module.exports = pool;
