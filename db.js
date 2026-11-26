// db.js
// ----------------------------------------------------
// This connects to a real MySQL database server (not a
// single file like before) and creates the tables + starter
// data in it the first time the app runs.
//
// MySQL queries are asynchronous (they return Promises),
// so every route file in this project uses "await db.get(...)",
// "await db.all(...)", "await db.run(...)" instead of the
// old synchronous ".get()/.all()/.run()" calls.
// ----------------------------------------------------

const mysql = require('mysql2/promise');

// A "pool" keeps a handful of ready-to-use connections open,
// so every request doesn't have to open a brand new connection
// to the database from scratch (that would be slow).
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'optimum_esg',
  waitForConnections: true,
  connectionLimit: 10,
});

// ---------------------------------------------------------
// Small helper functions so the rest of the app can write
// simple, readable queries without dealing with mysql2's
// raw [rows, fields] return shape every single time.
// ---------------------------------------------------------
const db = {
  // Use for SELECTs where you expect many rows back.
  async all(sql, params = []) {
    const [rows] = await pool.query(sql, params);
    return rows;
  },
  // Use for SELECTs where you expect zero or one row back.
  async get(sql, params = []) {
    const [rows] = await pool.query(sql, params);
    return rows[0];
  },
  // Use for INSERT / UPDATE / DELETE.
  // Returns { lastInsertRowid, changes } to match the shape
  // the route files already expect.
  async run(sql, params = []) {
    const [result] = await pool.query(sql, params);
    return { lastInsertRowid: result.insertId, changes: result.affectedRows };
  },
  pool,
};

// ---------------------------------------------------------
// 1. CREATE TABLES (only runs if they don't already exist)
// ---------------------------------------------------------
async function createTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      name          VARCHAR(255) NOT NULL,
      email         VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      company       VARCHAR(255),
      role          VARCHAR(20) NOT NULL DEFAULT 'user',
      created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS organizations (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      name        VARCHAR(255) NOT NULL UNIQUE,
      code        VARCHAR(50),
      industry    VARCHAR(100),
      plan        VARCHAR(50) NOT NULL DEFAULT 'Basic',
      country     VARCHAR(100),
      email       VARCHAR(255),
      status      VARCHAR(20) NOT NULL DEFAULT 'Active',
      created_by  INT,
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS energy_sources (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      code        VARCHAR(100) NOT NULL,
      name        VARCHAR(255) NOT NULL,
      category    VARCHAR(50),
      type        VARCHAR(50),
      renewable   TINYINT NOT NULL DEFAULT 0,
      ef          DOUBLE NOT NULL DEFAULT 0,
      description TEXT,
      country     VARCHAR(100),
      is_custom   TINYINT NOT NULL DEFAULT 0,
      created_by  INT,
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS meters (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      name        VARCHAR(255) NOT NULL,
      org         VARCHAR(255),
      site        VARCHAR(255),
      building    VARCHAR(255),
      source_id   INT,
      unit        VARCHAR(20) NOT NULL DEFAULT 'kWh',
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (source_id) REFERENCES energy_sources(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS readings (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      meter_id     INT NOT NULL,
      value        DOUBLE NOT NULL,
      reading_date DATE NOT NULL,
      co2e         DOUBLE NOT NULL,
      created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meter_id) REFERENCES meters(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS emission_factors (
      id           INT AUTO_INCREMENT PRIMARY KEY,
      source_code  VARCHAR(100) NOT NULL,
      source_name  VARCHAR(255) NOT NULL,
      country      VARCHAR(100) NOT NULL,
      standard     VARCHAR(100) NOT NULL,
      factor       DOUBLE NOT NULL,
      year         INT NOT NULL,
      scope        VARCHAR(20) NOT NULL,
      created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS profiles (
      user_id     INT PRIMARY KEY,
      phone       VARCHAR(50),
      dob         VARCHAR(20),
      website     VARCHAR(255),
      pic_src     MEDIUMTEXT,
      updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT,
      user_name   VARCHAR(255),
      action      VARCHAR(50) NOT NULL,
      entity      VARCHAR(50) NOT NULL,
      entity_id   INT,
      details     TEXT,
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

// ---------------------------------------------------------
// 2. SEED STARTER DATA (only if the tables are empty)
//    Same 13 built-in energy sources and 7 emission factors
//    as before, so the app works the same on day one.
// ---------------------------------------------------------
async function seedData() {
  const { n: orgCount } = await db.get('SELECT COUNT(*) AS n FROM organizations');

  if (orgCount === 0) {
    const builtInOrgs = [
      ['GreenCorp Ltd', 'GCL-001', 'Clean Energy', 'Enterprise', 'India', 'contact@greencorp.com', 'Active'],
      ['EcoVentures', 'ECV-002', 'Sustainable Agriculture', 'Professional', 'India', 'contact@ecoventures.com', 'Active'],
      ['CarbonZero Inc', 'CZI-003', 'Carbon Credits', 'Professional', 'USA', 'contact@carbonzero.com', 'Active'],
      ['NatureBank', 'NTB-004', 'Green Finance', 'Basic', 'UK', 'contact@naturebank.com', 'Pending'],
    ];

    for (const row of builtInOrgs) {
      await db.run(
        `INSERT INTO organizations (name, code, industry, plan, country, email, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }

  const { n: sourceCount } = await db.get('SELECT COUNT(*) AS n FROM energy_sources');

  if (sourceCount === 0) {
    const builtInSources = [
      ['GRID', 'Grid Electricity', 'Non-Renewable', 'Electricity', 0, 0.83, 'Standard utility grid electricity — national grid mix', 'IN'],
      ['SOLAR', 'Solar Power', 'Renewable', 'Electricity', 1, 0.0, 'Photovoltaic or concentrated solar — zero operational emissions', 'Global'],
      ['HYDRO', 'Hydroelectric Power', 'Renewable', 'Electricity', 1, 0.004, 'Run-of-river or reservoir hydroelectric generation', 'Global'],
      ['WIND', 'Wind Power', 'Renewable', 'Electricity', 1, 0.003, 'Onshore or offshore wind turbine generation', 'Global'],
      ['BIOMASS', 'Biomass Energy', 'Renewable', 'Fuel', 1, 0.12, 'Organic material combustion — carbon-neutral lifecycle', 'Global'],
      ['GEOTHERMAL', 'Geothermal Energy', 'Renewable', 'Thermal', 1, 0.038, 'Earth heat extraction for electricity or direct heating', 'Global'],
      ['NUCLEAR', 'Nuclear Energy', 'Low Carbon', 'Electricity', 0, 0.012, 'Uranium fission — very low lifecycle emissions', 'Global'],
      ['DIESEL_GEN', 'Diesel Generator', 'Non-Renewable', 'Fuel', 0, 2.68, 'Emergency or backup diesel combustion generator', 'IN'],
      ['NATURAL_GAS', 'Natural Gas Power', 'Non-Renewable', 'Fuel', 0, 0.202, 'Methane-based combustion — Scope 1 direct emissions', 'IN'],
      ['GREEN_PPA', 'Renewable PPA', 'Renewable', 'Electricity', 1, 0.0, 'Power Purchase Agreement from certified renewable source', 'Global'],
      ['REC', 'Renewable Energy Credits', 'Renewable', 'Electricity', 1, 0.0, 'Market-based instrument for renewable electricity claim', 'Global'],
      ['MIXED', 'Mixed Energy Source', 'Mixed', 'Electricity', 0, 0.42, 'Combined renewable and non-renewable grid supply', 'Global'],
      ['UNKNOWN', 'Unknown Source', 'Unknown', 'Electricity', 0, 0.83, 'Source not identified — uses default grid factor', 'Global'],
    ];

    for (const row of builtInSources) {
      await db.run(
        `INSERT INTO energy_sources (code, name, category, type, renewable, ef, description, country, is_custom)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        row
      );
    }
  }

  const { n: efCount } = await db.get('SELECT COUNT(*) AS n FROM emission_factors');

  if (efCount === 0) {
    const builtInFactors = [
      ['GRID', 'India Grid', 'IN', 'GHG Protocol', 0.83, 2025, 'Scope 2'],
      ['GRID', 'India Grid', 'IN', 'BEE India', 0.716, 2026, 'Scope 2'],
      ['GRID', 'US Grid', 'US', 'EPA', 0.386, 2025, 'Scope 2'],
      ['GRID', 'UK Grid', 'UK', 'DEFRA', 0.233, 2025, 'Scope 2'],
      ['DIESEL_GEN', 'Diesel', 'IN', 'GHG Protocol', 2.68, 2025, 'Scope 1'],
      ['NATURAL_GAS', 'Natural Gas', 'IN', 'GHG Protocol', 0.202, 2025, 'Scope 1'],
      ['SOLAR', 'Solar Power', 'Global', 'GHG Protocol', 0.0, 2025, 'Scope 2'],
    ];

    for (const row of builtInFactors) {
      await db.run(
        `INSERT INTO emission_factors (source_code, source_name, country, standard, factor, year, scope)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  }
}

// Called once from server.js at startup, before the server
// starts accepting requests — this guarantees the tables and
// starter data exist before anything tries to query them.
async function initDb() {
  await createTables();
  await seedData();
}

module.exports = db;
module.exports.initDb = initDb;
