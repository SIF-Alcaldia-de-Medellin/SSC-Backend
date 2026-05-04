/**
 * Tests de integración para Flujos Completos del Sistema de Múltiples Roles
 * Verifica escenarios end-to-end combinando autenticación, permisos y gestión de suplentes
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as request from 'supertest';
import { JwtService } from '@nestjs/jwt';

// Controllers
import { ContratoSuplenteController } from '../contratos/contrato-suplente.controller';
import { AuthController } from '../auth/auth.controller';

// Services
import { ContratoSuplenteService } from '../contratos/contrato-suplente.service';
import { UsuarioRolService } from '../usuarios/usuario-rol.service';
import { AuthService } from '../auth/auth.service';

// Entities
import { Usuario, RolUsuario } from '../usuarios/usuario.entity';
import { UsuarioRol } from '../usuarios/usuario-rol.entity';
import { Contrato } from '../contratos/contrato.entity';
import { ContratoSuplente } from '../contratos/contrato-suplente.entity';

// Guards and Auth
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

// Test utilities
import { TestUtils, beforeEachTest, afterAllTests, seedTestData, TEST_USERS } from '../test/test.utils';

describe('🎯 Complete Business Flows - Multiple Roles Integration', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let authService: AuthService;
  let usuarioRolService: UsuarioRolService;
  let contratoSuplenteService: ContratoSuplenteService;
  let contratoRepository: Repository<Contrato>;
  let dataSource: DataSource;
  let adminToken: string;
  let supervisorToken: string;
  let supleToken: string;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
    
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ContratoSuplenteController, AuthController],
      providers: [
        ContratoSuplenteService,
        UsuarioRolService,
        AuthService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockImplementation((payload) => `test-token-${payload.sub}`),
            verify: jest.fn().mockImplementation((token) => {
              const cedula = token.replace('test-token-', '');
              return { sub: cedula, email: `${cedula}@test.com` };
            })
          }
        },
        {
          provide: getRepositoryToken(ContratoSuplente),
          useValue: dataSource.getRepository(ContratoSuplente),
        },
        {
          provide: getRepositoryToken(Contrato),
          useValue: dataSource.getRepository(Contrato),
        },
        {
          provide: getRepositoryToken(Usuario),
          useValue: dataSource.getRepository(Usuario),
        },
        {
          provide: getRepositoryToken(UsuarioRol),
          useValue: dataSource.getRepository(UsuarioRol),
        },
      ],
    })
    .overrideGuard(JwtAuthGuard)
    .useValue({
      canActivate: (context) => {
        const request = context.switchToHttp().getRequest();
        const token = request.headers.authorization?.replace('Bearer ', '');
        
        if (token?.includes('admin-')) {
          request.user = { 
            cedula: TEST_USERS.admin.cedula, 
            roles: [RolUsuario.ADMIN],
            rol: RolUsuario.ADMIN
          };
        } else if (token?.includes('supervisor-')) {
          request.user = { 
            cedula: TEST_USERS.supervisor.cedula, 
            roles: [RolUsuario.SUPERVISOR],
            rol: RolUsuario.SUPERVISOR
          };
        } else if (token?.includes('suplente-')) {
          request.user = { 
            cedula: TEST_USERS.suplente.cedula, 
            roles: [RolUsuario.SUPLENTE_SUPERVISOR],
            rol: RolUsuario.SUPLENTE_SUPERVISOR
          };
        }
        
        return !!request.user;
      },
    })
    .overrideGuard(RolesGuard)
    .useValue({
      canActivate: (context) => {
        const request = context.switchToHttp().getRequest();
        return !!request.user;
      },
    })
    .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    jwtService = module.get<JwtService>(JwtService);
    authService = module.get<AuthService>(AuthService);
    usuarioRolService = module.get<UsuarioRolService>(UsuarioRolService);
    contratoSuplenteService = module.get<ContratoSuplenteService>(ContratoSuplenteService);
    contratoRepository = module.get<Repository<Contrato>>(getRepositoryToken(Contrato));

    // Crear tokens simplificados para pruebas
    adminToken = 'Bearer admin-token-123';
    supervisorToken = 'Bearer supervisor-token-456';
    supleToken = 'Bearer suplente-token-789';
  });

  beforeEach(async () => {
    await beforeEachTest();
    await seedTestData(dataSource);
  });

  afterAll(async () => {
    await app.close();
    await afterAllTests();
  });

  describe('🏢 Flujo: Gestión Completa de Empresa Constructora', () => {
    let contratoObra: Contrato;
    let contratoConsultoria: Contrato;

    beforeEach(async () => {
      // Crear contratos para simular proyectos de una empresa constructora
      contratoObra = await contratoRepository.save({
        usuarioCedula: TEST_USERS.supervisor.cedula,
        numeroContrato: 'OBRA-2024-001',
        anoSuscripcion: 2024,
        programa: 'Infraestructura Vial',
        tipoContrato: 'Obra Civil',
        objeto: 'Construcción de puente vehicular',
        identificadorSimple: 'PUENTE-001',
        contratista: 'Constructora Vías SAS',
        nroProceso: 'LP-001-2024',
        fechaIni: new Date('2024-01-15'),
        fechaTermIni: new Date('2024-12-15'),
        fechaTermAct: new Date('2024-12-15'),
        valorIni: 2500000000,
        valorTotal: 2500000000
      });

      contratoConsultoria = await contratoRepository.save({
        usuarioCedula: TEST_USERS.supervisor.cedula,
        numeroContrato: 'CONS-2024-002',
        anoSuscripcion: 2024,
        programa: 'Estudios y Diseños',
        tipoContrato: 'Consultoría',
        objeto: 'Diseño de sistema de alcantarillado',
        identificadorSimple: 'ALCANT-002',
        contratista: 'Ingenieros Consultores LTDA',
        nroProceso: 'LP-002-2024',
        fechaIni: new Date('2024-02-01'),
        fechaTermIni: new Date('2024-08-01'),
        fechaTermAct: new Date('2024-08-01'),
        valorIni: 800000000,
        valorTotal: 800000000
      });

      // Asignar rol de suplente al usuario designado
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('📋 Escenario: Supervisor Principal se va de vacaciones', async () => {
      // 1. PREPARACIÓN: Admin asigna suplente antes de vacaciones del supervisor
      console.log('🔧 Admin asigna suplente para el período de vacaciones...');
      
      const asignacion1 = await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: contratoObra.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Suplencia durante vacaciones del supervisor principal'
        })
        .expect(201);

      const asignacion2 = await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: contratoConsultoria.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Suplencia para proyecto de consultoría'
        })
        .expect(201);

      expect(asignacion1.body.activo).toBe(true);
      expect(asignacion2.body.activo).toBe(true);

      // 2. VERIFICACIÓN: Suplente puede ver sus nuevas responsabilidades
      console.log('👀 Suplente verifica sus nuevos contratos asignados...');
      
      const misContratos = await request(app.getHttpServer())
        .get('/contratos/suplentes/mis-contratos')
        .set('Authorization', supleToken)
        .expect(200);

      expect(misContratos.body.comoSuplente).toHaveLength(2);
      expect(misContratos.body.comoSuplente.map(c => c.contratoId)).toEqual(
        expect.arrayContaining([contratoObra.id, contratoConsultoria.id])
      );

      // 3. OPERACIÓN: Suplente gestiona los contratos durante vacaciones
      console.log('🏗️ Suplente opera durante vacaciones del supervisor...');
      
      // Verificar acceso a contratos específicos
      const contratosObra = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contratoObra.id}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratosObra.body).toHaveLength(1);
      expect(contratosObra.body[0].usuarioCedula).toBe(TEST_USERS.suplente.cedula);

      // 4. REGRESO: Supervisor regresa y suplente ya no es necesario
      console.log('🔄 Supervisor regresa, removiendo asignaciones de suplente...');
      
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoObra.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoConsultoria.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      // 5. VERIFICACIÓN FINAL: Suplente ya no tiene acceso
      console.log('✅ Verificando que suplente ya no tiene acceso...');
      
      const contratosFinales = await request(app.getHttpServer())
        .get('/contratos/suplentes/mis-contratos')
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratosFinales.body.comoSuplente).toHaveLength(0);
    });

    it('🚨 Escenario: Emergencia - Supervisor Principal incapacitado', async () => {
      // 1. EMERGENCIA: Supervisor principal incapacitado, necesita suplente inmediato
      console.log('🚨 Emergencia: Supervisor incapacitado, asignando suplente urgente...');
      
      // Admin asigna suplente de emergencia
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: contratoObra.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'EMERGENCIA: Suplencia por incapacidad del supervisor titular'
        })
        .expect(201);

      // 2. OPERACIÓN DE EMERGENCIA: Suplente debe poder operar inmediatamente
      console.log('⚡ Suplente opera en modo emergencia...');
      
      // Verificar que puede ver todos los suplentes del contrato (él mismo)
      const suplentesList = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contratoObra.id}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(suplentesList.body).toHaveLength(1);
      expect(suplentesList.body[0].observaciones).toContain('EMERGENCIA');

      // Verificar que aparece en sus contratos
      const contratosEmergencia = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(contratosEmergencia.body).toHaveLength(1);
      expect(contratosEmergencia.body[0].contratoId).toBe(contratoObra.id);

      // 3. RESOLUCIÓN: Supervisor se recupera o se asigna nuevo supervisor permanente
      console.log('💊 Resolviendo emergencia...');
      
      // Admin remueve suplente una vez resuelto
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoObra.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      // Verificar que ya no tiene acceso
      const verificacionFinal = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(verificacionFinal.body).toHaveLength(0);
    });
  });

  describe('🏗️ Flujo: Rotación de Personal y Múltiples Roles', () => {
    let proyecto1: Contrato;
    let proyecto2: Contrato;
    let proyecto3: Contrato;

    beforeEach(async () => {
      // Crear múltiples proyectos para simular rotación de personal
      proyecto1 = await contratoRepository.save({
        usuarioCedula: TEST_USERS.supervisor.cedula,
        numeroContrato: 'PROY-2024-001',
        anoSuscripcion: 2024,
        programa: 'Desarrollo Urbano',
        tipoContrato: 'Obra',
        objeto: 'Parque metropolitano',
        identificadorSimple: 'PARQUE-001',
        contratista: 'Paisajismo Verde SAS',
        nroProceso: 'CD-001-2024',
        fechaIni: new Date('2024-03-01'),
        fechaTermIni: new Date('2024-11-30'),
        fechaTermAct: new Date('2024-11-30'),
        valorIni: 1200000000,
        valorTotal: 1200000000
      });

      proyecto2 = await contratoRepository.save({
        usuarioCedula: TEST_USERS.admin.cedula, // Otro supervisor
        numeroContrato: 'PROY-2024-002',
        anoSuscripcion: 2024,
        programa: 'Movilidad',
        tipoContrato: 'Interventoría',
        objeto: 'Interventoría sistema BRT',
        identificadorSimple: 'BRT-002',
        contratista: 'Interventores Unidos LTDA',
        nroProceso: 'CD-002-2024',
        fechaIni: new Date('2024-04-01'),
        fechaTermIni: new Date('2024-10-01'),
        fechaTermAct: new Date('2024-10-01'),
        valorIni: 600000000,
        valorTotal: 600000000
      });

      proyecto3 = await contratoRepository.save({
        usuarioCedula: TEST_USERS.supervisor.cedula,
        numeroContrato: 'PROY-2024-003',
        anoSuscripcion: 2024,
        programa: 'Servicios Públicos',
        tipoContrato: 'Consultoría',
        objeto: 'Optimización red de acueducto',
        identificadorSimple: 'ACUED-003',
        contratista: 'Hidráulicos Expertos SAS',
        nroProceso: 'CD-003-2024',
        fechaIni: new Date('2024-05-01'),
        fechaTermIni: new Date('2024-09-01'),
        fechaTermAct: new Date('2024-09-01'),
        valorIni: 400000000,
        valorTotal: 400000000
      });
    });

    it('🔄 Escenario: Usuario evoluciona de Suplente a Supervisor con múltiples roles', async () => {
      // 1. ESTADO INICIAL: Usuario es solo suplente
      console.log('👤 Estado inicial: Usuario solo tiene rol de suplente...');
      
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      
      // Asignar como suplente a varios proyectos
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: proyecto1.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Suplente temporal en parque'
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: proyecto2.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Suplente en interventoría BRT'
        })
        .expect(201);

      // Verificar acceso como suplente
      const contratosComoSuplente = await request(app.getHttpServer())
        .get('/contratos/suplentes/mis-contratos')
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratosComoSuplente.body.comoSuplente).toHaveLength(2);
      expect(contratosComoSuplente.body.comoSupervisor).toHaveLength(0);

      // 2. EVOLUCIÓN: Usuario es promovido y se le asigna rol de supervisor
      console.log('⬆️ Promoción: Usuario obtiene rol de supervisor...');
      
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPERVISOR);

      // Crear un contrato donde será supervisor principal
      const proyectoNuevo = await contratoRepository.save({
        usuarioCedula: TEST_USERS.suplente.cedula, // Ahora es supervisor de este proyecto
        numeroContrato: 'PROY-2024-004',
        anoSuscripcion: 2024,
        programa: 'Educación',
        tipoContrato: 'Obra',
        objeto: 'Construcción colegio',
        identificadorSimple: 'COLEGIO-004',
        contratista: 'Constructora Educativa SAS',
        nroProceso: 'CD-004-2024',
        fechaIni: new Date('2024-06-01'),
        fechaTermIni: new Date('2024-12-31'),
        fechaTermAct: new Date('2024-12-31'),
        valorIni: 3000000000,
        valorTotal: 3000000000
      });

      // 3. VERIFICACIÓN: Usuario ahora tiene múltiples roles y responsabilidades
      console.log('🎭 Verificando múltiples roles y responsabilidades...');
      
      // Actualizar mock del guard para reflejar múltiples roles
      const updatedModule = await Test.createTestingModule({
        controllers: [ContratoSuplenteController],
        providers: [
          ContratoSuplenteService,
          UsuarioRolService,
          {
            provide: getRepositoryToken(ContratoSuplente),
            useValue: dataSource.getRepository(ContratoSuplente),
          },
          {
            provide: getRepositoryToken(Contrato),
            useValue: dataSource.getRepository(Contrato),
          },
          {
            provide: getRepositoryToken(Usuario),
            useValue: dataSource.getRepository(Usuario),
          },
          {
            provide: getRepositoryToken(UsuarioRol),
            useValue: dataSource.getRepository(UsuarioRol),
          },
        ],
      })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          const request = context.switchToHttp().getRequest();
          const token = request.headers.authorization?.replace('Bearer ', '');
          
          if (token?.includes('suplente-')) {
            request.user = { 
              cedula: TEST_USERS.suplente.cedula, 
              roles: [RolUsuario.SUPLENTE_SUPERVISOR, RolUsuario.SUPERVISOR], // Múltiples roles
              rol: RolUsuario.SUPLENTE_SUPERVISOR
            };
          }
          
          return !!request.user;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({
        canActivate: () => true,
      })
      .compile();

      const newApp = updatedModule.createNestApplication();
      await newApp.init();

      // Verificar que puede acceder tanto como supervisor como suplente
      const contratosMultiplesRoles = await request(newApp.getHttpServer())
        .get('/contratos/suplentes/mis-contratos')
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratosMultiplesRoles.body.comoSuplente).toHaveLength(2); // Proyectos 1 y 2
      // comoSupervisor estará vacío porque ese endpoint no maneja contratos como supervisor

      await newApp.close();

      // 4. OPERACIÓN COMPLEJA: Usuario maneja responsabilidades mixtas
      console.log('🎯 Usuario opera con responsabilidades mixtas...');
      
      // Como suplente en proyecto1
      const suplementesProyecto1 = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${proyecto1.id}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(suplementesProyecto1.body).toHaveLength(1);

      // Verificar sus contratos como suplente
      const finalContratos = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(finalContratos.body).toHaveLength(2); // Solo los que tiene como suplente
    });
  });

  describe('🔒 Flujo: Seguridad y Validación de Permisos', () => {
    let contratoSecreto: Contrato;

    beforeEach(async () => {
      contratoSecreto = await contratoRepository.save({
        usuarioCedula: TEST_USERS.admin.cedula, // Solo admin tiene acceso
        numeroContrato: 'SECRETO-2024-001',
        anoSuscripcion: 2024,
        programa: 'Seguridad Nacional',
        tipoContrato: 'Consultoría Especializada',
        objeto: 'Sistema de seguridad crítica',
        identificadorSimple: 'SECURITY-001',
        contratista: 'SecureTech Internacional SAS',
        nroProceso: 'RFP-SEC-001',
        fechaIni: new Date('2024-01-01'),
        fechaTermIni: new Date('2024-12-31'),
        fechaTermAct: new Date('2024-12-31'),
        valorIni: 5000000000,
        valorTotal: 5000000000
      });

      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('🛡️ Escenario: Intento de acceso no autorizado a contrato restringido', async () => {
      // 1. INTENTO NO AUTORIZADO: Supervisor regular intenta asignar suplente a contrato ajeno
      console.log('🚫 Supervisor intenta asignar suplente a contrato que no supervisa...');
      
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', supervisorToken) // Supervisor no puede asignar suplentes
        .send({
          contratoId: contratoSecreto.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Intento no autorizado'
        })
        .expect(403); // Debe fallar

      // 2. VERIFICACIÓN: Suplente no puede ver contrato al que no tiene acceso
      console.log('👀 Suplente no puede ver contrato restringido...');
      
      const contratosNoAutorizados = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contratoSecreto.id}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratosNoAutorizados.body).toHaveLength(0); // No debe ver suplentes

      // 3. ACCESO AUTORIZADO: Solo admin puede asignar suplente
      console.log('✅ Solo admin puede asignar suplente a contrato restringido...');
      
      const asignacionAutorizada = await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: contratoSecreto.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Asignación autorizada por admin'
        })
        .expect(201);

      expect(asignacionAutorizada.body.activo).toBe(true);

      // 4. VERIFICACIÓN POST-ASIGNACIÓN: Ahora suplente puede ver el contrato
      console.log('🔓 Después de asignación, suplente puede acceder...');
      
      const contratoAccesible = await request(app.getHttpServer())
        .get(`/contratos/suplentes/contrato/${contratoSecreto.id}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(contratoAccesible.body).toHaveLength(1);
      expect(contratoAccesible.body[0].usuarioCedula).toBe(TEST_USERS.suplente.cedula);

      // 5. REVOCACIÓN: Admin remueve acceso
      console.log('🔒 Admin revoca acceso...');
      
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoSecreto.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      // Verificar que ya no tiene acceso
      const sinAcceso = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(sinAcceso.body).toHaveLength(0);
    });

    it('🔐 Escenario: Validación de jerarquía de permisos', async () => {
      // 1. CONFIGURACIÓN: Crear estructura de permisos compleja
      console.log('🏗️ Configurando estructura de permisos compleja...');
      
      // Admin asigna suplente
      await request(app.getHttpServer())
        .post('/contratos/suplentes')
        .set('Authorization', adminToken)
        .send({
          contratoId: contratoSecreto.id,
          usuarioCedula: TEST_USERS.suplente.cedula,
          observaciones: 'Suplente con acceso limitado'
        })
        .expect(201);

      // 2. VERIFICACIÓN DE JERARQUÍA: Admin puede ver todos los suplentes
      console.log('👑 Admin puede ver todos los suplentes...');
      
      const vistaAdmin = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200);

      expect(vistaAdmin.body).toHaveLength(1);

      // 3. SUPLENTE PUEDE VER SOLO SUS ASIGNACIONES
      console.log('👤 Suplente puede ver solo sus propias asignaciones...');
      
      const vistaSuplente = await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', supleToken)
        .expect(200);

      expect(vistaSuplente.body).toHaveLength(1);

      // 4. SUPLENTE NO PUEDE VER ASIGNACIONES DE OTROS
      console.log('🚫 Suplente no puede ver asignaciones de otros usuarios...');
      
      await request(app.getHttpServer())
        .get(`/contratos/suplentes/usuario/${TEST_USERS.admin.cedula}`)
        .set('Authorization', supleToken)
        .expect(403); // Debe fallar

      // 5. SUPERVISOR NO PUEDE REMOVER SUPLENTES
      console.log('⛔ Supervisor no puede remover suplentes...');
      
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoSecreto.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', supervisorToken)
        .expect(403); // Debe fallar

      // 6. SOLO ADMIN PUEDE REMOVER
      console.log('✅ Solo admin puede remover suplentes...');
      
      await request(app.getHttpServer())
        .delete(`/contratos/suplentes/${contratoSecreto.id}/${TEST_USERS.suplente.cedula}`)
        .set('Authorization', adminToken)
        .expect(200); // Debe funcionar
    });
  });
}); 