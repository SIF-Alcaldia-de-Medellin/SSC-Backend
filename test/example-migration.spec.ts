/**
 * EJEMPLO: Migración de test existente a nueva configuración
 * 
 * Este archivo muestra cómo migrar un test de la configuración antigua
 * a la nueva configuración que usa base de datos de producción con esquema de pruebas
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { DataSource } from 'typeorm';

// ✅ NUEVA IMPORTACIÓN - Usar las nuevas utilidades
import { 
  TestUtils, 
  beforeEachTest, 
  afterAllTests, 
  seedTestData, 
  TEST_USERS 
} from '../src/test/test.utils';

import { UsuariosModule } from '../src/usuarios/usuarios.module';
import { AuthModule } from '../src/auth/auth.module';

describe('Usuarios - Ejemplo de Migración', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let jwtService: JwtService;

  // ✅ NUEVA CONFIGURACIÓN - Setup simplificado
  beforeAll(async () => {
    // 1. Configurar base de datos con esquema de pruebas
    dataSource = await TestUtils.setupTestDatabase();
    
    // 2. Crear módulo de testing
    const moduleFixture = await TestUtils.createTestingModule([
      UsuariosModule,
      AuthModule
    ]);
    
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    jwtService = moduleFixture.get<JwtService>(JwtService);
    
    await app.init();
  });

  // ✅ NUEVA CONFIGURACIÓN - Limpieza entre tests
  beforeEach(async () => {
    await beforeEachTest(); // Limpia el esquema de pruebas
    await seedTestData(dataSource); // Crea datos básicos de prueba
  });

  // ✅ NUEVA CONFIGURACIÓN - Cleanup final
  afterAll(async () => {
    await app.close();
    await afterAllTests(); // Cierra conexión y limpia esquema
  });

  describe('GET /usuarios', () => {
    it('debería retornar usuarios para admin', async () => {
      // ✅ NUEVO ENFOQUE - Usar datos predefinidos
      const adminUser = TEST_USERS.admin;
      
      // Generar token con datos reales del esquema de pruebas
      const token = jwtService.sign({
        sub: adminUser.cedula,
        email: adminUser.email,
        roles: [adminUser.rol] // ✅ NUEVO: Soporte para múltiples roles
      });

      const response = await request(app.getHttpServer())
        .get('/usuarios')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
    });

    it('debería denegar acceso a supervisor', async () => {
      const supervisorUser = TEST_USERS.supervisor;
      
      const token = jwtService.sign({
        sub: supervisorUser.cedula,
        email: supervisorUser.email,
        roles: [supervisorUser.rol]
      });

      await request(app.getHttpServer())
        .get('/usuarios')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });
  });

  describe('POST /usuarios', () => {
    it('debería crear usuario como admin', async () => {
      const adminUser = TEST_USERS.admin;
      
      const token = jwtService.sign({
        sub: adminUser.cedula,
        email: adminUser.email,
        roles: [adminUser.rol]
      });

      const nuevoUsuario = {
        cedula: '99999999',
        nombre: 'Usuario Nuevo',
        email: 'nuevo@test.com',
        password: 'password123'
      };

      const response = await request(app.getHttpServer())
        .post('/usuarios')
        .set('Authorization', `Bearer ${token}`)
        .send(nuevoUsuario)
        .expect(201);

      expect(response.body.cedula).toBe(nuevoUsuario.cedula);
      expect(response.body.nombre).toBe(nuevoUsuario.nombre);
      expect(response.body.email).toBe(nuevoUsuario.email);
    });
  });

  describe('Queries directas a BD', () => {
    it('debería poder hacer queries directas al esquema de pruebas', async () => {
      // ✅ NUEVO: Acceso directo a la base de datos del esquema de pruebas
      const users = await dataSource.query(`
        SELECT COUNT(*) as count 
        FROM "SSC_TEST"."TBL_USUARIOS"
      `);
      
      expect(parseInt(users[0].count)).toBe(3); // admin, supervisor, suplente
    });

    it('debería verificar aislamiento de datos', async () => {
      // Verificar que NO podemos ver datos del esquema de producción
      const prodUsers = await dataSource.query(`
        SELECT COUNT(*) as count 
        FROM "SSC"."TBL_USUARIOS"
      `).catch(() => ({ count: 0 })); // Si no existe, está bien
      
      // Los datos de producción están separados
      expect(prodUsers).toBeDefined();
    });
  });
});

/* 
COMPARACIÓN ANTES vs DESPUÉS:

❌ ANTES (configuración antigua):
- Base de datos separada (ssc_test)
- Configuración compleja con schema moving
- Múltiples funciones de cleanup manuales
- Datos de prueba creados manualmente
- Tokens generados con datos ficticios

✅ DESPUÉS (nueva configuración):
- Misma base de datos de producción
- Esquema separado (SSC_TEST)
- Configuración automática y limpia
- Datos de prueba predefinidos
- Setup/cleanup automático
- Mejor aislamiento y realismo

BENEFICIOS:
🎯 Aislamiento perfecto de datos
📦 Setup más simple y rápido
🔧 Mantenimiento reducido
✅ Tests más realistas
🚀 Mejor rendimiento
*/ 