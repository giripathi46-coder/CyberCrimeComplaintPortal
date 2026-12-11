require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function resolveSchemaPath() {
  const candidates = [
    path.resolve(__dirname, '..', 'database', 'schema.sql'),
    path.resolve(__dirname, '..', '..', 'database', 'schema.sql'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(`Could not locate schema.sql in: ${candidates.join(', ')}`);
  }
  return found;
}

function getDbConfig() {
  const connectionUrl = process.env.MYSQL_URL || process.env.DATABASE_URL;
  const ssl = process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

  if (connectionUrl) {
    const parsed = new URL(connectionUrl);
    return {
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, '') || 'cyber_crime_portal',
      multipleStatements: true,
      ssl,
    };
  }

  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'cyber_crime_portal',
    multipleStatements: true,
    ssl,
  };
}

async function initDatabase() {
  const schemaPath = resolveSchemaPath();
  let sql = fs.readFileSync(schemaPath, 'utf8');

  const config = getDbConfig();
  const isCustomOrManagedDb =
    Boolean(process.env.MYSQL_URL || process.env.DATABASE_URL) ||
    (config.database && config.database !== 'cyber_crime_portal');

  if (isCustomOrManagedDb) {
    sql = sql
      .replace(/CREATE DATABASE IF NOT EXISTS\s+cyber_crime_portal[\s\S]*?;/i, '')
      .replace(/USE\s+cyber_crime_portal\s*;/i, '');
  } else {
    const { database, ...serverConfig } = config;
    const bootstrapConn = await mysql.createConnection(serverConfig);
    try {
      await bootstrapConn.query(sql);
      console.log(`Database schema deployed successfully (${database}).`);
      return;
    } finally {
      await bootstrapConn.end();
    }
  }

  const connection = await mysql.createConnection(config);
  try {
    await connection.query(sql);
    console.log(`Database schema deployed successfully (${config.database}).`);
  } finally {
    await connection.end();
  }
}

initDatabase().catch((err) => {
  console.error('Schema deployment failed:', err.message);
  process.exit(1);
});
