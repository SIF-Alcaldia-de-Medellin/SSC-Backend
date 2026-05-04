/**
 * Tests de integración para ContratoSuplenteController
 * Verifica los endpoints REST para gestión de suplentes
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';

import { AppModule } from '../app.module';
import { initializeTestSchema } from '../test/test-config';
import { afterAllTests } from '../test/test.utils';
import { Usuario, RolUsuario } from '../usuarios/usuario.entity';
import { UsuarioRol } from '../usuarios/usuario-rol.entity';
import { Contrato } from './contrato.entity';
import { ContratoSuplente } from './contrato-suplente.entity';
import { JwtService } from '@nestjs/jwt';
import { UsuarioRolService } from '../usuarios/usuario-rol.service';
import { ContratoSuplenteService } from './contrato-suplente.service';

// Define the DTO interface for the test
interface CreateContratoSuplenteDto {
  contratoId: number;
  usuarioCedula: string;
  observaciones: string;
}

/**
 * 🌐 Integration Tests for ContratoSuplenteController
 * 
 * Tests the REST API endpoints for managing suplente assignments to contracts.
 * Uses unique data per test to avoid conflicts and improve isolation.
 */
describe('🌐 ContratoSuplenteController - Integration Tests', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let usuarioRepository: Repository<Usuario>;
  let usuarioRolRepository: Repository<UsuarioRol>;
  let contratoRepository: Repository<Contrato>;
  let contratoSuplenteRepository: Repository<ContratoSuplente>;
  let usuarioRolService: UsuarioRolService;
  let contratoSuplenteService: ContratoSuplenteService;

  // Test data - will be created uniquely per test
  let adminToken: string;
  let uniqueCounter = Date.now();

  // Helper to create unique test identifiers
  const getUniqueId = () => `${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2, 4)}`;

  // Helper to create a unique test user
  const createTestUser = async (role: RolUsuario, suffix: string = '') => {
    const uniqueId = getUniqueId();
    const userData = {
      cedula: `${uniqueId}${suffix}`.slice(0, 19), // Ensure max 19 chars to fit in VARCHAR(20)
      nombre: `Test User ${uniqueId}`,
      email: `test${uniqueId}@test.com`,
      password: 'testpass123',
      rol: role,
      fechaRegistro: new Date(),
      requiresPasswordChange: false,
      ultimaActualizacionPassword: new Date(),
    };

    const user = await usuarioRepository.save(userData);
    
    // Create role entry
    await usuarioRolRepository.save({
      usuarioCedula: user.cedula,
      rol: role,
      fechaAsignacion: new Date(),
    });

    return user;
  };

  // Helper to create a unique test contract
  const createTestContract = async (supervisorCedula: string) => {
    const uniqueId = getUniqueId();
    const contractData = {
      numeroContrato: `TEST-${uniqueId}`,
      anoSuscripcion: 2024,
      objeto: `Test Contract ${uniqueId}`,
      fechaInicio: new Date('2024-01-01'),
      fechaTerminacionInicial: new Date('2024-12-31'),
      fechaTerminacionActual: new Date('2024-12-31'),
      valorInicial: 1000000,
      valorTotal: 1000000,
      usuarioCedula: supervisorCedula, // Use usuarioCedula instead of supervisorCedula
      programa: `Test Program ${uniqueId}`,
      tipoContrato: 'Obra',
      contratista: `Test Contratista ${uniqueId}`,
      numeroProceso: `PROC-${uniqueId}`,
      identificadorSimple: `T${uniqueId}`,
    };

    return await contratoRepository.save(contractData);
  };

  // Helper to generate JWT token
  const generateToken = (user: Usuario) => {
    const payload = { sub: user.cedula, rol: user.rol, roles: [user.rol] };
    return `Bearer ${jwtService.sign(payload)}`;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    // Get services and repositories
    dataSource = moduleFixture.get<DataSource>(DataSource);
    jwtService = moduleFixture.get<JwtService>(JwtService);
    usuarioRepository = moduleFixture.get<Repository<Usuario>>(getRepositoryToken(Usuario));
    usuarioRolRepository = moduleFixture.get<Repository<UsuarioRol>>(getRepositoryToken(UsuarioRol));
    contratoRepository = moduleFixture.get<Repository<Contrato>>(getRepositoryToken(Contrato));
    contratoSuplenteRepository = moduleFixture.get<Repository<ContratoSuplente>>(getRepositoryToken(ContratoSuplente));
    usuarioRolService = moduleFixture.get<UsuarioRolService>(UsuarioRolService);
    contratoSuplenteService = moduleFixture.get<ContratoSuplenteService>(ContratoSuplenteService);

    // Initialize test schema
    await initializeTestSchema(dataSource);

    // Create admin user and token (reused across tests)
    const adminUser = await createTestUser(RolUsuario.ADMIN, 'ADMIN');
    adminToken = generateToken(adminUser);
  });

  afterAll(async () => {
    await afterAllTests();
    await app.close();
  });

  describe('POST /contratos/suplentes - Asignar Suplente', () => {
    it('debería fallar sin autenticación', async () => {
      const createDto: CreateContratoSuplenteDto = {
        contratoId: 999,
        usuarioCedula: 'TEST123',
        observaciones: 'Test',
      };

      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .send(createDto)
        .expect(401);
    });

    it('debería asignar suplente correctamente', async () => {
      // Create unique test data for this test
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP');
      const contrato = await createTestContract(supervisor.cedula);

      const createDto: CreateContratoSuplenteDto = {
        contratoId: contrato.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Asignación de prueba',
      };

      const response = await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto)
        .expect(201);

      expect(response.body.activo).toBe(true);
      expect(response.body.usuarioCedula).toBe(suplente.cedula);
      expect(response.body.contratoId).toBe(contrato.id);
    });

    it('debería fallar con datos inválidos', async () => {
      const createDto = {
        contratoId: 'invalid', // Should be number
        usuarioCedula: '',      // Should not be empty
        observaciones: '',      // Should not be empty
      };

      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto)
        .expect(400);
    });

    it('debería fallar al asignar usuario sin rol de suplente', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP2');
      const normalUser = await createTestUser(RolUsuario.SUPERVISOR, 'NORM'); // Not SUPLENTE_SUPERVISOR
      const contrato = await createTestContract(supervisor.cedula);

      const createDto: CreateContratoSuplenteDto = {
        contratoId: contrato.id,
        usuarioCedula: normalUser.cedula,
        observaciones: 'Test assignment',
      };

      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto)
        .expect(400);
    });

    it('debería fallar al asignar mismo suplente dos veces', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP3');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP3');
      const contrato = await createTestContract(supervisor.cedula);

      const createDto: CreateContratoSuplenteDto = {
        contratoId: contrato.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Primera asignación',
      };

      // Primera asignación - debe funcionar
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto)
        .expect(201);

      // Segunda asignación - debe fallar
      createDto.observaciones = 'Segunda asignación';
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto)
        .expect(409);
    });
  });

  describe('GET /contratos/suplentes/contrato/:contratoId - Obtener Suplentes de Contrato', () => {
    it('debería obtener todos los suplentes de un contrato como admin', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP4');
      const suplente1 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP41');
      const suplente2 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP42');
      const contrato = await createTestContract(supervisor.cedula);

      // Assign both suplentes
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente1.cedula,
        observaciones: 'Suplente 1',
      });
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente2.cedula,
        observaciones: 'Suplente 2',
      });

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body).toHaveLength(2);
      const cedulasSuplentes = response.body.map(s => s.usuarioCedula);
      expect(cedulasSuplentes).toContain(suplente1.cedula);
      expect(cedulasSuplentes).toContain(suplente2.cedula);
    });

    it('debería permitir acceso a supervisor del contrato', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP5');
      const suplente1 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP51');
      const suplente2 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP52');
      const contrato = await createTestContract(supervisor.cedula);
      const supervisorToken = generateToken(supervisor);

      // Assign suplentes
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente1.cedula,
        observaciones: 'Suplente 1',
      });
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente2.cedula,
        observaciones: 'Suplente 2',
      });

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', supervisorToken)
        .expect(200);

      expect(response.body).toHaveLength(2);
    });

    it('debería fallar sin autenticación', async () => {
      await request(app.getHttpServer())
        .get('/contratos/suplentes/contrato/999')
        .expect(401);
    });

    it('debería retornar array vacío para contrato sin suplentes', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP6');
      const contrato = await createTestContract(supervisor.cedula);

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body).toHaveLength(0);
    });
  });

  describe('GET /contratos/suplentes/usuario/:usuarioCedula - Obtener Contratos de Usuario', () => {
    it('debería obtener todos los contratos del usuario como admin', async () => {
      // Create unique test data
      const supervisor1 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP7');
      const supervisor2 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP8');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP7');
      const contrato1 = await createTestContract(supervisor1.cedula);
      const contrato2 = await createTestContract(supervisor2.cedula);

      // Assign suplente to both contracts
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato1.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Assignment 1',
      });
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato2.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Assignment 2',
      });

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body).toHaveLength(2);
      const contratoIds = response.body.map(c => c.contratoId);
      expect(contratoIds).toContain(contrato1.id);
      expect(contratoIds).toContain(contrato2.id);
    });

    it('debería permitir al usuario ver sus propios contratos', async () => {
      // Create unique test data
      const supervisor1 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP9');
      const supervisor2 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP10');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP9');
      const supleToken = generateToken(suplente);
      const contrato1 = await createTestContract(supervisor1.cedula);
      const contrato2 = await createTestContract(supervisor2.cedula);

      // Assign suplente to both contracts
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato1.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Assignment 1',
      });
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato2.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Assignment 2',
      });

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${suplente.cedula}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(response.body).toHaveLength(2);
    });

    it('debería fallar si usuario no admin trata de ver contratos de otro', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP11');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP11');
      const otherUser = await createTestUser(RolUsuario.SUPERVISOR, 'OTHER');
      const supleToken = generateToken(suplente);

      await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${otherUser.cedula}`)
        .set('Authorization', supleToken)
        .expect(403);
    });

    it('debería retornar array vacío para usuario sin contratos', async () => {
      // Create unique test data
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP12');

      const response = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(response.body).toHaveLength(0);
    });
  });

  describe('DELETE /contratos/suplentes/:id - Remover Suplente', () => {
    it('debería remover asignación correctamente', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'SUP13');
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'SUP13');
      const contrato = await createTestContract(supervisor.cedula);

      // Assign suplente
      const assignment = await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Test assignment',
      });

      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${assignment.contratoId}/${assignment.usuarioCedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      // Verify assignment is marked as inactive
      const removedAssignment = await contratoSuplenteRepository.findOne({
        where: { contratoId: assignment.contratoId, usuarioCedula: assignment.usuarioCedula }
      });
      expect(removedAssignment?.activo).toBe(false);
    });

    it('debería fallar sin autenticación', async () => {
      await request(app.getHttpServer())
        .delete('/contratos/suplentes/999/TEST123')
        .expect(401);
    });
  });

  describe('📊 Casos de Uso Complejos', () => {
    it('debería manejar flujo completo de gestión de suplentes vía API', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR, 'FLOW');
      const suplente1 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'FLOW1');
      const suplente2 = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR, 'FLOW2');
      const contrato = await createTestContract(supervisor.cedula);

      // 1. Asignar primer suplente
      const createDto1: CreateContratoSuplenteDto = {
        contratoId: contrato.id,
        usuarioCedula: suplente1.cedula,
        observaciones: 'Primer suplente',
      };

      const assignResponse = await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto1)
        .expect(201);

      expect(assignResponse.body.activo).toBe(true);

      // 2. Verificar que aparece en la lista
      const listResponse1 = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(listResponse1.body).toHaveLength(1);
      expect(listResponse1.body[0].usuarioCedula).toBe(suplente1.cedula);

      // 3. Asignar segundo suplente
      const createDto2: CreateContratoSuplenteDto = {
        contratoId: contrato.id,
        usuarioCedula: suplente2.cedula,
        observaciones: 'Segundo suplente',
      };

      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send(createDto2)
        .expect(201);

      // 4. Verificar que ambos aparecen
      const listResponse2 = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(listResponse2.body).toHaveLength(2);

      // 5. Remover primer suplente
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contrato.id}/${suplente1.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      // 6. Verificar que solo queda el segundo
      const listResponse3 = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contrato.id}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(listResponse3.body).toHaveLength(1);
      expect(listResponse3.body[0].usuarioCedula).toBe(suplente2.cedula);
    });
  });
}); 