import { config } from 'dotenv';

// Cargar variables de entorno de prueba
config({ path: '.env.test' });

// Aumentar el timeout para pruebas de integración
jest.setTimeout(30000);

// Variables de entorno por defecto para tests si no están definidas (con prefijo TEST_)
if (!process.env.TEST_DB_HOST) process.env.TEST_DB_HOST = 'localhost';
if (!process.env.TEST_DB_PORT) process.env.TEST_DB_PORT = '5432';
if (!process.env.TEST_DB_USERNAME) process.env.TEST_DB_USERNAME = 'postgres';
if (!process.env.TEST_DB_PASSWORD) process.env.TEST_DB_PASSWORD = 'postgres';
if (!process.env.TEST_DB_DATABASE) process.env.TEST_DB_DATABASE = 'ssc_database';
if (!process.env.NODE_ENV) process.env.NODE_ENV = 'test';

console.log('🧪 Test environment configured:');
console.log(`📍 Database: ${process.env.TEST_DB_HOST}:${process.env.TEST_DB_PORT}/${process.env.TEST_DB_DATABASE}`);
console.log(`🏗️ Test Schema: SSC_TEST`);
console.log(`🔧 Environment: ${process.env.NODE_ENV}`); 