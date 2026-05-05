import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import * as path from 'path';

// Cargar variables de entorno de test
config({ path: '.env.test' });

// Schema de pruebas separado del de producción
const TEST_SCHEMA = 'SSC_TEST';

export const testDbConfig: TypeOrmModuleOptions = {
  type: 'postgres',
  // Usar las variables de entorno correctas del archivo .env.test
  host: process.env.TEST_DB_HOST || 'localhost',
  port: parseInt(process.env.TEST_DB_PORT || '5432', 10),
  username: process.env.TEST_DB_USERNAME || 'postgres',
  password: process.env.TEST_DB_PASSWORD || 'postgres',
  database: process.env.TEST_DB_DATABASE || 'ssc_database',
  
  // Schema separado para pruebas
  schema: TEST_SCHEMA,
  
  entities: [path.join(__dirname, '../**/*.entity{.ts,.js}')],
  migrations: [path.join(__dirname, '../database/migrations/*.{ts,js}')],
  migrationsRun: false, // Lo manejaremos manualmente
  synchronize: false,
  dropSchema: false,
  logging: false,
  
  // Configuración mejorada para Azure PostgreSQL
  ssl: process.env.TEST_DB_SSL !== 'false' ? {
    rejectUnauthorized: false,
  } : false,
  
  // Configuración de pool de conexiones para mayor estabilidad
  extra: {
    max: 5, // Máximo de conexiones
    min: 1, // Mínimo de conexiones
    idleTimeoutMillis: 30000, // Timeout para conexiones inactivas
    connectionTimeoutMillis: 10000, // Timeout para establecer conexión
    acquireTimeoutMillis: 60000, // Timeout para obtener conexión del pool
    ssl: process.env.TEST_DB_SSL !== 'false' ? {
      rejectUnauthorized: false,
    } : undefined,
  },
};

/**
 * Inicializa el esquema de pruebas
 * Crea el esquema si no existe y ejecuta las migraciones
 */
export async function initializeTestSchema(dataSource: DataSource): Promise<void> {
  try {
    console.log(`🧪 Inicializando esquema de pruebas: ${TEST_SCHEMA}`);
    console.log(`📍 Conectado a: ${process.env.TEST_DB_HOST}:${process.env.TEST_DB_PORT}/${process.env.TEST_DB_DATABASE}`);
    
    // 1. Crear el esquema si no existe
    await dataSource.query(`CREATE SCHEMA IF NOT EXISTS "${TEST_SCHEMA}"`);
    
    // 2. Verificar si las tablas ya existen
    const tablesExist = await dataSource.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = $1 
      AND table_name = 'TBL_USUARIOS'
    `, [TEST_SCHEMA]);
    
    if (parseInt(tablesExist[0].count) === 0) {
      console.log('📦 Ejecutando migraciones en esquema de pruebas...');
      
      // Ejecutar migraciones en el esquema de pruebas
      await runMigrationsInTestSchema(dataSource);
      
      console.log('✅ Esquema de pruebas inicializado correctamente');
    } else {
      console.log('🧹 Esquema existe, limpiando datos...');
      await cleanTestData(dataSource);
    }
    
  } catch (error) {
    console.error('❌ Error inicializando esquema de pruebas:', error);
    throw error;
  }
}

/**
 * Ejecuta las migraciones en el esquema de pruebas
 */
async function runMigrationsInTestSchema(dataSource: DataSource): Promise<void> {
  try {
    // Limpiar tabla de migraciones si existe
    await dataSource.query(`DROP TABLE IF EXISTS "${TEST_SCHEMA}".migrations CASCADE`);
    
    // Establecer el esquema de pruebas como default para la sesión
    await dataSource.query(`SET search_path TO "${TEST_SCHEMA}"`);
    
    console.log('🔧 Ejecutando migraciones con timeout extendido...');
    
    // Ejecutar migraciones con transacciones individuales para mayor estabilidad
    await dataSource.runMigrations({ 
      transaction: 'each',
      fake: false 
    });
    
    console.log('📦 Migraciones ejecutadas correctamente');
    
  } catch (error) {
    console.error('❌ Error ejecutando migraciones:', error);
    throw error;
  } finally {
    // Restaurar search_path por defecto
    try {
      await dataSource.query(`SET search_path TO "$user", public`);
    } catch (releaseError) {
      console.log('⚠️ Error restaurando search_path:', releaseError.message);
    }
  }
}

/**
 * Limpia todos los datos del esquema de pruebas
 * Compatible con Azure PostgreSQL (no requiere session_replication_role)
 */
export async function cleanTestData(dataSource: DataSource): Promise<void> {
  try {
    // Obtener todas las tablas del esquema de pruebas ordenadas por dependencias
    const tables = await dataSource.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = $1 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `, [TEST_SCHEMA]);
    
    if (tables.length === 0) {
      console.log('No hay tablas para limpiar');
      return;
    }
    
    // En Azure PostgreSQL, usamos TRUNCATE CASCADE que maneja las FK automáticamente
    // Orden específico para evitar problemas de dependencias
    const tableOrder = [
      'TBL_SEGUIMIENTOACTIVIDAD',
      'TBL_SEGUIMIENTOGENERAL', 
      'TBL_ADICIONES',
      'TBL_MODIFICACIONES',
      'TBL_USUARIO_ROLES',
      'TBL_CONTRATO_SUPLENTES',
      'TBL_CUO',
      'TBL_ACTIVIDADES',
      'TBL_CONTRATOS',
      'TBL_USUARIOS'
    ];
    
    // Limpiar tablas en orden específico usando CASCADE
    for (const tableName of tableOrder) {
      const tableExists = tables.find(t => t.table_name === tableName);
      if (tableExists) {
        await dataSource.query(`TRUNCATE TABLE "${TEST_SCHEMA}"."${tableName}" CASCADE`);
      }
    }
    
    // Limpiar cualquier tabla que no esté en el orden específico
    for (const table of tables) {
      if (!tableOrder.includes(table.table_name)) {
        await dataSource.query(`TRUNCATE TABLE "${TEST_SCHEMA}"."${table.table_name}" CASCADE`);
      }
    }
    
    console.log(`🧹 Limpiadas ${tables.length} tablas del esquema de pruebas`);
    
  } catch (error) {
    console.error('❌ Error limpiando datos de prueba:', error);
    throw error;
  }
}

/**
 * Elimina completamente el esquema de pruebas
 * Útil para cleanup después de los tests
 */
export async function dropTestSchema(dataSource: DataSource): Promise<void> {
  try {
    await dataSource.query(`DROP SCHEMA IF EXISTS "${TEST_SCHEMA}" CASCADE`);
    console.log(`🗑️ Esquema de pruebas ${TEST_SCHEMA} eliminado`);
  } catch (error) {
    console.error('❌ Error eliminando esquema de pruebas:', error);
    // No lanzar error, ya que esto es cleanup
  }
}

/**
 * Función auxiliar para crear un usuario de prueba en el esquema de tests
 */
export async function createTestUser(dataSource: DataSource, userData: any) {
  return await dataSource.query(`
    INSERT INTO "${TEST_SCHEMA}"."TBL_USUARIOS" 
    ("USU_CEDULA", "USU_NOMBRE", "USU_EMAIL", "USU_PASSWORD", "USU_ROL")
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `, [userData.cedula, userData.nombre, userData.email, userData.password, userData.rol]);
}

/**
 * Función auxiliar para crear un contrato de prueba
 */
export async function createTestContract(dataSource: DataSource, contractData: any) {
  return await dataSource.query(`
    INSERT INTO "${TEST_SCHEMA}"."TBL_CONTRATOS" 
    ("CON_USU_CEDULA", "CON_NRO_CONTRATO", "CON_ANO_SUSCRIPCION", "CON_PROGRAMA", 
     "CON_TIPO_CONTRATO", "CON_OBJETO", "CON_IDENTIFICADOR_SIMPLE", "CON_CONTRATISTA", 
     "CON_NRO_PROCESO", "CON_FECHA_INI", "CON_FECHA_TER_INI", "CON_FECHA_TER_ACT", 
     "CON_VALOR_INI", "CON_VALOR_TOTAL")
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    RETURNING *
  `, [
    contractData.usuCedula, contractData.nroContrato, contractData.anoSuscripcion,
    contractData.programa, contractData.tipoContrato, contractData.objeto,
    contractData.identificadorSimple, contractData.contratista, contractData.nroProceso,
    contractData.fechaIni, contractData.fechaTermIni, contractData.fechaTermAct,
    contractData.valorIni, contractData.valorTotal
  ]);
} 