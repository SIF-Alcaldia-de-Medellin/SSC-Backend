import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import * as path from 'path';

// Cargar variables de entorno de test
config({ path: '.env.test' });

// Usar la configuración centralizada
export { 
  testDbConfig,
  initializeTestSchema,
  cleanTestData,
  dropTestSchema,
  createTestUser,
  createTestContract
} from '../src/test/test-config';

/**
 * Función de inicialización para tests e2e
 * Wrapper para mantener compatibilidad con tests existentes
 */
export async function initializeTestDatabase(dataSource: DataSource) {
  const { initializeTestSchema } = await import('../src/test/test-config');
  await initializeTestSchema(dataSource);
} 