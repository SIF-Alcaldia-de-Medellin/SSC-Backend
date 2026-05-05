import { DataSource } from 'typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { testDbConfig, initializeTestSchema, cleanTestData, createTestUser, createTestContract } from './test-config';
import { RolUsuario } from '../usuarios/usuario.entity';

/**
 * Configuración base para tests de integración
 * Inicializa el esquema de pruebas y proporciona funciones de utilidad
 */
export class TestUtils {
  private static dataSource: DataSource | null = null;
  
  /**
   * Configurar la base de datos de pruebas
   */
  static async setupTestDatabase(): Promise<DataSource> {
    if (!this.dataSource) {
      // Extraer solo las opciones necesarias para DataSource
      const { retryAttempts, retryDelay, autoLoadEntities, verboseRetryLog, manualInitialization, ...dataSourceOptions } = testDbConfig;
      this.dataSource = new DataSource(dataSourceOptions as any);
      await this.dataSource.initialize();
      await initializeTestSchema(this.dataSource);
    }
    return this.dataSource;
  }
  
  /**
   * Limpiar datos entre tests
   */
  static async cleanupBetweenTests(): Promise<void> {
    if (this.dataSource) {
      await cleanTestData(this.dataSource);
    }
  }
  
  /**
   * Cerrar la conexión de base de datos
   */
  static async teardownTestDatabase(): Promise<void> {
    if (this.dataSource && this.dataSource.isInitialized) {
      await this.dataSource.destroy();
      this.dataSource = null;
    }
  }
  
  /**
   * Obtener el datasource para queries directas
   */
  static getDataSource(): DataSource {
    if (!this.dataSource) {
      throw new Error('DataSource not initialized. Call setupTestDatabase() first.');
    }
    return this.dataSource;
  }
  
  /**
   * Crear módulo de testing con configuración estándar
   */
  static async createTestingModule(modules: any[]): Promise<TestingModule> {
    await this.setupTestDatabase();
    
    return await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(testDbConfig),
        ...modules
      ],
    }).compile();
  }
}

/**
 * Datos de prueba predefinidos
 */
export const TEST_USERS = {
  admin: {
    cedula: '12345678',
    nombre: 'Admin Test',
    email: 'admin@test.com',
    password: '$2b$10$test.hash.admin',
    rol: RolUsuario.ADMIN
  },
  supervisor: {
    cedula: '87654321',
    nombre: 'Supervisor Test',
    email: 'supervisor@test.com',
    password: '$2b$10$test.hash.supervisor',
    rol: RolUsuario.SUPERVISOR
  },
  suplente: {
    cedula: '11111111',
    nombre: 'Suplente Test',
    email: 'suplente@test.com',
    password: '$2b$10$test.hash.suplente',
    rol: RolUsuario.SUPLENTE_SUPERVISOR
  }
};

export const TEST_CONTRACTS = {
  contract1: {
    usuarioCedula: '87654321',
    numeroContrato: `TEST-BASE-1`,  // Número corto base, será reemplazado por timestamp
    anoSuscripcion: 2024,
    programa: 'Programa Test',
    tipoContrato: 'Obra',
    objeto: 'Contrato de prueba para testing',
    identificadorSimple: `T-BASE-1`,  // Identificador corto base
    contratista: 'Contratista Test SAS',
    numeroProceso: `P-BASE-1`,  // Proceso corto base
    fechaInicio: new Date('2024-01-01'),
    fechaTerminacionInicial: new Date('2024-12-31'),
    fechaTerminacionActual: new Date('2024-12-31'),
    valorInicial: 100000000,
    valorTotal: 100000000
  },
  contract2: {
    usuarioCedula: '87654321',
    numeroContrato: `TEST-BASE-2`,  // Número corto base, será reemplazado por timestamp
    anoSuscripcion: 2024,
    programa: 'Programa Test 2',
    tipoContrato: 'Consultoría',
    objeto: 'Segundo contrato de prueba',
    identificadorSimple: `T-BASE-2`,  // Identificador corto base
    contratista: 'Consultor Test LTDA',
    numeroProceso: `P-BASE-2`,  // Proceso corto base
    fechaInicio: new Date('2024-02-01'),
    fechaTerminacionInicial: new Date('2024-11-30'),
    fechaTerminacionActual: new Date('2024-11-30'),
    valorInicial: 50000000,
    valorTotal: 50000000
  }
};

/**
 * Funciones auxiliares para crear datos de prueba
 */
export async function seedTestData(dataSource: DataSource) {
  // Obtener repositories para usar TypeORM en lugar de SQL crudo
  const usuarioRepository = dataSource.getRepository('Usuario');
  const contratoRepository = dataSource.getRepository('Contrato');
  
  // Crear usuarios de prueba usando TypeORM
  await usuarioRepository.save([
    TEST_USERS.admin,
    TEST_USERS.supervisor,
    TEST_USERS.suplente
  ]);
  
  // Generar identificador único corto para esta ejecución (últimos 6 dígitos del timestamp)
  const shortId = Date.now().toString().slice(-6);
  const uniqueContract1 = {
    ...TEST_CONTRACTS.contract1,
    numeroContrato: `TEST-${shortId}-1`,        // Máximo 15 caracteres
    identificadorSimple: `T${shortId}-1`,       // Máximo 10 caracteres
    numeroProceso: `P${shortId}-1`              // Máximo 10 caracteres
  };
  
  const uniqueContract2 = {
    ...TEST_CONTRACTS.contract2,
    numeroContrato: `TEST-${shortId}-2`,        // Máximo 15 caracteres
    identificadorSimple: `T${shortId}-2`,       // Máximo 10 caracteres
    numeroProceso: `P${shortId}-2`              // Máximo 10 caracteres
  };
  
  // Crear contratos de prueba usando TypeORM con números únicos
  await contratoRepository.save([uniqueContract1, uniqueContract2]);
  
  console.log('🌱 Datos de prueba creados exitosamente');
}

/**
 * Función para ejecutar en beforeEach de tests
 */
export async function beforeEachTest() {
  await TestUtils.cleanupBetweenTests();
}

/**
 * Función para ejecutar en afterAll de tests
 */
export async function afterAllTests() {
  await TestUtils.teardownTestDatabase();
} 

/**
 * Asigna un suplente a un contrato solo si no está ya asignado
 */
export async function asignarSuplenteCondicional(
  contratoSuplenteService: any,
  contratoId: number,
  usuarioCedula: string,
  observaciones: string = 'Asignación de prueba'
) {
  const yaEsSuplente = await contratoSuplenteService.esSuplente(contratoId, usuarioCedula);
  if (!yaEsSuplente) {
    await contratoSuplenteService.asignarSuplente({
      contratoId,
      usuarioCedula,
      observaciones
    });
  }
}

/**
 * Asigna un rol a un usuario solo si no lo tiene ya
 */
export async function asignarRolCondicional(
  usuarioRolService: any,
  usuarioCedula: string,
  rol: any
) {
  const roles = await usuarioRolService.obtenerRolesUsuario(usuarioCedula);
  if (!roles.includes(rol)) {
    await usuarioRolService.asignarRol(usuarioCedula, rol);
  }
} 

/**
 * Limpia todas las asignaciones de suplente de un usuario antes de crear nuevas
 */
export async function limpiarYAsignarSuplente(
  contratoSuplenteService: any,
  dataSource: any,
  usuarioCedula: string,
  contratoId: number,
  observaciones: string = 'Asignación de prueba'
) {
  // Limpiar todas las asignaciones existentes del usuario
  const contratoSuplenteRepository = dataSource.getRepository('ContratoSuplente');
  await contratoSuplenteRepository.delete({ usuarioCedula });
  
  // Crear la nueva asignación
  await contratoSuplenteService.asignarSuplente({
    contratoId,
    usuarioCedula,
    observaciones
  });
} 

/**
 * Limpia completamente la base de datos y recrea datos base para tests críticos
 */
export async function resetCompleteParaTest(dataSource: any) {
  // Limpiar completamente todas las tablas
  await TestUtils.cleanupBetweenTests();
  
  // Recrear solo los datos base necesarios (usuarios y contratos)
  await seedTestData(dataSource);
  
  console.log('🔄 Estado completamente reseteado para test independiente');
} 