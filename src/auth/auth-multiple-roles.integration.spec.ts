/**
 * Tests de integración para Autenticación con Múltiples Roles
 * Verifica JWT strategy, guards y permisos con el nuevo sistema de roles
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { AuthService } from './auth.service';
import { Usuario, RolUsuario } from '../usuarios/usuario.entity';
import { UsuarioRol } from '../usuarios/usuario-rol.entity';
import { UsuarioRolService } from '../usuarios/usuario-rol.service';
import { TestUtils, beforeEachTest, afterAllTests, seedTestData, TEST_USERS } from '../test/test.utils';

// Controller de prueba para testear autenticación y autorización
@Controller('test-auth')
class TestAuthController {
  @Get('public')
  getPublic() {
    return { message: 'Endpoint público' };
  }

  @Get('authenticated')
  @UseGuards(JwtAuthGuard)
  getAuthenticated(@Request() req) {
    return { 
      message: 'Usuario autenticado',
      user: {
        cedula: req.user.cedula,
        roles: req.user.roles,
        rol: req.user.rol
      }
    };
  }

  @Get('admin-only')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolUsuario.ADMIN)
  getAdminOnly(@Request() req) {
    return { 
      message: 'Solo administradores',
      user: req.user
    };
  }

  @Get('supervisor-only')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolUsuario.SUPERVISOR)
  getSupervisorOnly(@Request() req) {
    return { 
      message: 'Solo supervisores',
      user: req.user
    };
  }

  @Get('suplente-only')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolUsuario.SUPLENTE_SUPERVISOR)
  getSuplenteOnly(@Request() req) {
    return { 
      message: 'Solo suplentes',
      user: req.user
    };
  }

  @Get('supervisor-or-suplente')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  getSupervisorOrSuplente(@Request() req) {
    return { 
      message: 'Supervisores o suplentes',
      user: req.user
    };
  }

  @Get('multiple-roles-required')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  getMultipleRoles(@Request() req) {
    return { 
      message: 'Cualquier rol autorizado',
      user: req.user
    };
  }
}

describe('🔐 Authentication Multiple Roles - Integration Tests', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let authService: AuthService;
  let usuarioRolService: UsuarioRolService;
  let usuarioRepository: Repository<Usuario>;
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
    
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TestAuthController],
      providers: [
        AuthService,
        UsuarioRolService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockImplementation((payload) => `fake-jwt-token-${payload.sub}`),
            verify: jest.fn().mockImplementation((token) => {
              const cedula = token.replace('fake-jwt-token-', '');
              return { sub: cedula, email: `${cedula}@test.com` };
            })
          }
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
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    jwtService = module.get<JwtService>(JwtService);
    authService = module.get<AuthService>(AuthService);
    usuarioRolService = module.get<UsuarioRolService>(UsuarioRolService);
    usuarioRepository = module.get<Repository<Usuario>>(getRepositoryToken(Usuario));
  });

  beforeEach(async () => {
    await beforeEachTest();
    await seedTestData(dataSource);
  });

  afterAll(async () => {
    await app.close();
    await afterAllTests();
  });

  describe('🔓 Endpoints Públicos', () => {
    it('debería permitir acceso sin autenticación', async () => {
      const response = await request(app.getHttpServer())
        .get('/test-auth/public')
        .expect(200);

      expect(response.body.message).toBe('Endpoint público');
    });
  });

  describe('🔑 Autenticación Básica', () => {
    it('debería autenticar usuario con token válido', async () => {
      // Crear token para el usuario admin
      const token = `fake-jwt-token-${TEST_USERS.admin.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Usuario autenticado');
      expect(response.body.user.cedula).toBe(TEST_USERS.admin.cedula);
      expect(response.body.user.roles).toEqual([TEST_USERS.admin.rol]);
    });

    it('debería fallar sin token', async () => {
      await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .expect(401);
    });

    it('debería fallar con token inválido', async () => {
      await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    });
  });

  describe('👑 Autorización con Roles Únicos', () => {
    it('debería permitir acceso a admin en endpoint admin-only', async () => {
      const token = `fake-jwt-token-${TEST_USERS.admin.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/admin-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Solo administradores');
    });

    it('debería denegar acceso a supervisor en endpoint admin-only', async () => {
      const token = `fake-jwt-token-${TEST_USERS.supervisor.cedula}`;

      await request(app.getHttpServer())
        .get('/test-auth/admin-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('debería permitir acceso a supervisor en endpoint supervisor-only', async () => {
      const token = `fake-jwt-token-${TEST_USERS.supervisor.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/supervisor-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Solo supervisores');
    });

    it('debería permitir acceso a suplente en endpoint suplente-only', async () => {
      const token = `fake-jwt-token-${TEST_USERS.suplente.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/suplente-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Solo suplentes');
    });
  });

  describe('🎭 Autorización con Múltiples Roles', () => {
    beforeEach(async () => {
      // Asignar múltiples roles al usuario supervisor
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPERVISOR);
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería permitir acceso con uno de los roles requeridos', async () => {
      const token = `fake-jwt-token-${TEST_USERS.supervisor.cedula}`;

      // El usuario tiene SUPERVISOR y SUPLENTE_SUPERVISOR, endpoint requiere uno de ellos
      const response = await request(app.getHttpServer())
        .get('/test-auth/supervisor-or-suplente')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Supervisores o suplentes');
      expect(response.body.user.roles).toContain(RolUsuario.SUPERVISOR);
      expect(response.body.user.roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería permitir acceso a usuario con múltiples roles en endpoint múltiple', async () => {
      const token = `fake-jwt-token-${TEST_USERS.supervisor.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/multiple-roles-required')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.message).toBe('Cualquier rol autorizado');
      expect(response.body.user.roles).toHaveLength(2);
    });

    it('debería denegar acceso si no tiene ningún rol requerido', async () => {
      // Admin no tiene rol de supervisor ni suplente
      const token = `fake-jwt-token-${TEST_USERS.admin.cedula}`;

      await request(app.getHttpServer())
        .get('/test-auth/supervisor-or-suplente')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });
  });

  describe('🔄 Cambios Dinámicos de Roles', () => {
    it('debería reflejar cambios de roles en tiempo real', async () => {
      const userCedula = TEST_USERS.supervisor.cedula;
      const token = `fake-jwt-token-${userCedula}`;

      // 1. Inicialmente solo puede acceder a supervisor-only
      await request(app.getHttpServer())
        .get('/test-auth/supervisor-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/test-auth/suplente-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      // 2. Asignar rol suplente
      await usuarioRolService.asignarRol(userCedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // 3. Ahora puede acceder a ambos endpoints
      await request(app.getHttpServer())
        .get('/test-auth/supervisor-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/test-auth/suplente-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // 4. Remover rol supervisor
      await usuarioRolService.removerRol(userCedula, RolUsuario.SUPERVISOR);

      // 5. Solo puede acceder a suplente-only
      await request(app.getHttpServer())
        .get('/test-auth/supervisor-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/test-auth/suplente-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('📊 Casos de Uso Complejos', () => {
    it('debería manejar usuario con todos los roles', async () => {
      const userCedula = TEST_USERS.supervisor.cedula;
      const token = `fake-jwt-token-${userCedula}`;

      // Asignar todos los roles
      await usuarioRolService.asignarRol(userCedula, RolUsuario.ADMIN);
      await usuarioRolService.asignarRol(userCedula, RolUsuario.SUPERVISOR);
      await usuarioRolService.asignarRol(userCedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // Debe poder acceder a todos los endpoints
      const endpoints = [
        '/test-auth/admin-only',
        '/test-auth/supervisor-only', 
        '/test-auth/suplente-only',
        '/test-auth/supervisor-or-suplente',
        '/test-auth/multiple-roles-required'
      ];

      for (const endpoint of endpoints) {
        await request(app.getHttpServer())
          .get(endpoint)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
      }

      // Verificar que el usuario tiene todos los roles
      const response = await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.user.roles).toHaveLength(3);
      expect(response.body.user.roles).toContain(RolUsuario.ADMIN);
      expect(response.body.user.roles).toContain(RolUsuario.SUPERVISOR);
      expect(response.body.user.roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería manejar usuario sin roles adicionales', async () => {
      const userCedula = TEST_USERS.admin.cedula;
      const token = `fake-jwt-token-${userCedula}`;

      // Usuario admin solo tiene su rol básico, no roles adicionales
      const response = await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Solo debe tener el rol básico (admin)
      expect(response.body.user.roles).toEqual([RolUsuario.ADMIN]);
      expect(response.body.user.rol).toBe(RolUsuario.ADMIN);

      // Puede acceder a admin-only pero no a otros
      await request(app.getHttpServer())
        .get('/test-auth/admin-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/test-auth/supervisor-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('debería validar jerarquía de permisos correctamente', async () => {
      // Probar diferentes combinaciones de roles
      const testCases = [
        {
          user: TEST_USERS.admin.cedula,
          expectedAccess: ['admin-only', 'multiple-roles-required'],
          expectedDenied: ['supervisor-only', 'suplente-only', 'supervisor-or-suplente']
        },
        {
          user: TEST_USERS.supervisor.cedula,
          expectedAccess: ['supervisor-only', 'multiple-roles-required'],
          expectedDenied: ['admin-only', 'suplente-only']
        },
        {
          user: TEST_USERS.suplente.cedula,
          expectedAccess: ['suplente-only', 'supervisor-or-suplente', 'multiple-roles-required'],
          expectedDenied: ['admin-only', 'supervisor-only']
        }
      ];

      for (const testCase of testCases) {
        const token = `fake-jwt-token-${testCase.user}`;

        // Verificar accesos permitidos
        for (const endpoint of testCase.expectedAccess) {
          await request(app.getHttpServer())
            .get(`/test-auth/${endpoint}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        }

        // Verificar accesos denegados
        for (const endpoint of testCase.expectedDenied) {
          await request(app.getHttpServer())
            .get(`/test-auth/${endpoint}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(403);
        }
      }
    });
  });

  describe('🔧 Compatibilidad con Rol Único', () => {
    it('debería mantener compatibilidad con sistema de rol único', async () => {
      const token = `fake-jwt-token-${TEST_USERS.admin.cedula}`;

      const response = await request(app.getHttpServer())
        .get('/test-auth/authenticated')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Debe incluir tanto el rol único (compatibilidad) como los roles múltiples
      expect(response.body.user.rol).toBe(RolUsuario.ADMIN);
      expect(response.body.user.roles).toEqual([RolUsuario.ADMIN]);
    });

    it('debería funcionar con guards que verifican rol único', async () => {
      // Los guards deben funcionar tanto con req.user.rol como req.user.roles
      const adminToken = `fake-jwt-token-${TEST_USERS.admin.cedula}`;
      const supervisorToken = `fake-jwt-token-${TEST_USERS.supervisor.cedula}`;

      // Admin puede acceder
      await request(app.getHttpServer())
        .get('/test-auth/admin-only')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Supervisor no puede acceder a admin-only
      await request(app.getHttpServer())
        .get('/test-auth/admin-only')
        .set('Authorization', `Bearer ${supervisorToken}`)
        .expect(403);
    });
  });
}); 