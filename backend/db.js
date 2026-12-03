require('dotenv').config();
const sql = require('mssql/msnodesqlv8');

const config = {
  server: process.env.DB_SERVER || '.\\SQLEXPRESS',
  database: process.env.DB_NAME || 'StudentManagementDB',
  driver: 'ODBC Driver 18 for SQL Server',
  options: {
    trustedConnection: process.env.DB_TRUSTED_CONNECTION !== 'false',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
    encrypt: false,
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

const pool = new sql.ConnectionPool(config);
pool.on('error', error => console.error('Database pool error:', error));
let connection;
function getPool() {
  if (!connection) connection = pool.connect().catch(error => {
    connection = null;
    throw error;
  });
  return connection;
}

module.exports = { sql, getPool, pool };
