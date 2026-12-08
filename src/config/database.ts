
/*
Responsible for creating/configuring your Sequelize instance.
*/

import { Sequelize } from 'sequelize';
import mysql2 from 'mysql2';

import { env } from './env';

const sequelize = new Sequelize(
  env.database.name,
  env.database.user,
  env.database.password,
  {
    host: env.database.host,
    port: env.database.port,
    dialect: 'mysql',
    // Sequelize loads dialect drivers dynamically; this explicit reference
    // ensures Vercel includes mysql2 in the serverless function bundle.
    dialectModule: mysql2,
    // TiDB Cloud public endpoints require TLS. Node.js trusts the CA used by
    // TiDB Cloud Starter/Essential, so no bundled CA certificate is needed.
    dialectOptions:
      env.nodeEnv === 'production'
        ? { ssl: { minVersion: 'TLSv1.2' } }
        : undefined,
    logging: env.nodeEnv === 'development' ? console.log : false,

    define: {
      timestamps: true,
      // Sequelize will map createdAt → created_at (cleaner database column names)
      underscored: true,
    },

  }
);

let connectionPromise: Promise<void> | null = null;

const connectDatabase = (): Promise<void> => {
  if (!connectionPromise) {
    connectionPromise = sequelize
      .authenticate()
      .then(() => {
        // await sequelize.sync(); // NOT USED IN PRODUCTION
        console.log('Database connected successfully');
      })
      .catch((error: unknown) => {
        connectionPromise = null;
        console.error('Database connection failed:', error);
        throw error;
      });
  }

  return connectionPromise;
};

export { sequelize, connectDatabase };
