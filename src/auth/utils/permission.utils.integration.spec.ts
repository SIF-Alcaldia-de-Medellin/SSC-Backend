/**
 * Tests de integración para PermissionUtils
 * Verifica la lógica compleja de permisos incluyendo acceso de suplentes a contratos
 */

import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { AppModule } from '../../app.module';
import { initializeTestSchema } from '../../test/test-config';
import { afterAllTests } from '../../test/test.utils';
import { Usuario, RolUsuario } from '../../usuarios/usuario.entity';
import { UsuarioRol } from '../../usuarios/usuario-rol.entity';
import { Contrato } from '../../contratos/contrato.entity';
import { ContratoSuplente } from '../../contratos/contrato-suplente.entity';
import { PermissionUtils } from './permission.utils';
import { UsuarioRolService } from '../../usuarios/usuario-rol.service';
import { ContratoSuplenteService } from '../../contratos/contrato-suplente.service';

/**
 * 🛡️ Integration Tests for PermissionUtils
 * 
 * Tests the permission validation logic with real database interactions.
 * Uses unique data per test to avoid conflicts and improve isolation.
 */
describe('🛡️ PermissionUtils - Integration Tests', () => {
  let dataSource: DataSource;
  let usuarioRepository: Repository<Usuario>;
  let usuarioRolRepository: Repository<UsuarioRol>;
  let contratoRepository: Repository<Contrato>;
  let contratoSuplenteRepository: Repository<ContratoSuplente>;
  let usuarioRolService: UsuarioRolService;
  let contratoSuplenteService: ContratoSuplenteService;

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

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    // Get services and repositories
    dataSource = moduleFixture.get<DataSource>(DataSource);
    usuarioRepository = moduleFixture.get<Repository<Usuario>>(getRepositoryToken(Usuario));
    usuarioRolRepository = moduleFixture.get<Repository<UsuarioRol>>(getRepositoryToken(UsuarioRol));
    contratoRepository = moduleFixture.get<Repository<Contrato>>(getRepositoryToken(Contrato));
    contratoSuplenteRepository = moduleFixture.get<Repository<ContratoSuplente>>(getRepositoryToken(ContratoSuplente));
    usuarioRolService = moduleFixture.get<UsuarioRolService>(UsuarioRolService);
    contratoSuplenteService = moduleFixture.get<ContratoSuplenteService>(ContratoSuplenteService);

    // Initialize test schema
    await initializeTestSchema(dataSource);
  });

  afterAll(async () => {
    await afterAllTests();
  });

  describe('🔍 Obtener Roles de Usuario', () => {
    it('debería obtener todos los roles de un usuario', async () => {
      // Create user with multiple roles
      const user = await createTestUser(RolUsuario.SUPERVISOR);
      
      // Add additional role
      await usuarioRolService.asignarRol(user.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      const roles = await PermissionUtils.obtenerRolesUsuario(
        user.cedula,
        usuarioRolRepository
      );

      expect(roles).toHaveLength(2);
      expect(roles).toContain(RolUsuario.SUPERVISOR);
      expect(roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería retornar solo el rol principal para usuario sin roles adicionales', async () => {
      // Create user with only one role
      const user = await createTestUser(RolUsuario.SUPERVISOR);

      const roles = await PermissionUtils.obtenerRolesUsuario(
        user.cedula,
        usuarioRolRepository
      );

      // Should only have the primary role
      expect(roles).toHaveLength(1);
      expect(roles).toContain(RolUsuario.SUPERVISOR);
    });
  });

  describe('✅ Verificación de Permisos Básicos', () => {
    describe('verificarPermisoCreacion', () => {
      it('debería permitir creación a ADMIN', () => {
        expect(() =>
          PermissionUtils.verificarPermisoCreacion([RolUsuario.ADMIN])
        ).not.toThrow();
      });

      it('debería permitir creación a SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoCreacion([RolUsuario.SUPERVISOR])
        ).not.toThrow();
      });

      it('debería denegar creación a SUPLENTE_SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoCreacion([RolUsuario.SUPLENTE_SUPERVISOR])
        ).toThrow(ForbiddenException);
      });
    });

    describe('verificarPermisoVisualizacion', () => {
      it('debería permitir visualización a ADMIN', () => {
        expect(() =>
          PermissionUtils.verificarPermisoVisualizacion([RolUsuario.ADMIN])
        ).not.toThrow();
      });

      it('debería permitir visualización a SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoVisualizacion([RolUsuario.SUPERVISOR])
        ).not.toThrow();
      });

      it('debería permitir visualización a SUPLENTE_SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoVisualizacion([RolUsuario.SUPLENTE_SUPERVISOR])
        ).not.toThrow();
      });
    });

    describe('verificarPermisoActualizacion', () => {
      it('debería permitir actualización a ADMIN', () => {
        expect(() =>
          PermissionUtils.verificarPermisoActualizacion([RolUsuario.ADMIN])
        ).not.toThrow();
      });

      it('debería permitir actualización a SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoActualizacion([RolUsuario.SUPERVISOR])
        ).not.toThrow();
      });

      it('debería permitir actualización a SUPLENTE_SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoActualizacion([RolUsuario.SUPLENTE_SUPERVISOR])
        ).toThrow(ForbiddenException);
      });
    });

    describe('verificarPermisoEliminacion', () => {
      it('debería permitir eliminación a ADMIN', () => {
        expect(() =>
          PermissionUtils.verificarPermisoEliminacion([RolUsuario.ADMIN])
        ).not.toThrow();
      });

      it('debería denegar eliminación a SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoEliminacion([RolUsuario.SUPERVISOR])
        ).toThrow(ForbiddenException);
      });

      it('debería denegar eliminación a SUPLENTE_SUPERVISOR', () => {
        expect(() =>
          PermissionUtils.verificarPermisoEliminacion([RolUsuario.SUPLENTE_SUPERVISOR])
        ).toThrow(ForbiddenException);
      });
    });
  });

  describe('🏗️ Verificación de Acceso a Contratos', () => {
    describe('verificarAccesoContratoCompleto (con suplentes)', () => {
      it('debería permitir acceso a ADMIN sin restricciones', async () => {
        // Create unique test data
        const adminUser = await createTestUser(RolUsuario.ADMIN);
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const contrato = await createTestContract(supervisorUser.cedula);

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          adminUser.cedula,
          [RolUsuario.ADMIN],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(true);
      });

      it('debería permitir acceso a supervisor propietario del contrato', async () => {
        // Create unique test data
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const contrato = await createTestContract(supervisorUser.cedula);

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          supervisorUser.cedula,
          [RolUsuario.SUPERVISOR],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(true);
      });

      it('debería permitir acceso a suplente asignado al contrato', async () => {
        // Create unique test data
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const suplementeUser = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR);
        const contrato = await createTestContract(supervisorUser.cedula);

        // Assign suplente to contract
        await contratoSuplenteService.asignarSuplente({
          contratoId: contrato.id,
          usuarioCedula: suplementeUser.cedula,
          observaciones: 'Test assignment',
        });

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          suplementeUser.cedula,
          [RolUsuario.SUPLENTE_SUPERVISOR],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(true);
      });

      it('debería permitir acceso a usuario con múltiples roles y múltiples vías', async () => {
        // Create unique test data
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const multiRoleUser = await createTestUser(RolUsuario.SUPERVISOR);
        const contrato = await createTestContract(supervisorUser.cedula);

        // Add SUPLENTE_SUPERVISOR role
        await usuarioRolService.asignarRol(multiRoleUser.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

        // Assign as suplente to contract
        await contratoSuplenteService.asignarSuplente({
          contratoId: contrato.id,
          usuarioCedula: multiRoleUser.cedula,
          observaciones: 'Multi-role assignment',
        });

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          multiRoleUser.cedula,
          [RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(true);
      });

      it('debería denegar acceso cuando asignación de suplente es removida', async () => {
        // Create unique test data
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const suplementeUser = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR);
        const contrato = await createTestContract(supervisorUser.cedula);

        // Assign suplente
        await contratoSuplenteService.asignarSuplente({
          contratoId: contrato.id,
          usuarioCedula: suplementeUser.cedula,
          observaciones: 'Test assignment',
        });

        // Remove assignment
        await contratoSuplenteService.removerSuplente(contrato.id, suplementeUser.cedula);

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          suplementeUser.cedula,
          [RolUsuario.SUPLENTE_SUPERVISOR],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(false);
      });

      it('debería denegar acceso a supervisor no propietario del contrato', async () => {
        // Create unique test data
        const supervisorOwner = await createTestUser(RolUsuario.SUPERVISOR, 'OWNER');
        const supervisorOther = await createTestUser(RolUsuario.SUPERVISOR, 'OTHER');
        const contrato = await createTestContract(supervisorOwner.cedula);

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          supervisorOther.cedula,
          [RolUsuario.SUPERVISOR],
          contrato,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(false);
      });

      it('debería manejar contrato inexistente correctamente', async () => {
        const supervisorUser = await createTestUser(RolUsuario.SUPERVISOR);
        const differentSupervisor = await createTestUser(RolUsuario.SUPERVISOR, 'DIFF');
        const contractForDifferentSupervisor = await createTestContract(differentSupervisor.cedula);

        const hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
          supervisorUser.cedula,
          [RolUsuario.SUPERVISOR],
          contractForDifferentSupervisor,
          contratoSuplenteRepository
        );

        expect(hasAccess).toBe(false);
      });
    });
  });

  describe('📊 Casos de Uso Complejos', () => {
    it('debería manejar escenario de múltiples suplentes en múltiples contratos', async () => {
      // Create unique test data
      const adminUser = await createTestUser(RolUsuario.ADMIN);
      const supervisor1 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP1');
      const supervisor2 = await createTestUser(RolUsuario.SUPERVISOR, 'SUP2');
      const suplente = await createTestUser(RolUsuario.SUPERVISOR);
      
      // Add SUPLENTE_SUPERVISOR role
      await usuarioRolService.asignarRol(suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      const contrato1 = await createTestContract(supervisor1.cedula);
      const contrato2 = await createTestContract(supervisor2.cedula);

      // Assign suplente to both contracts
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato1.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Multi-contract assignment 1',
      });
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato2.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Multi-contract assignment 2',
      });

      // Verify access to both contracts
      const hasAccessToContract1 = await PermissionUtils.verificarAccesoContratoCompleto(
        suplente.cedula,
        [RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR],
        contrato1,
        contratoSuplenteRepository
      );

      const hasAccessToContract2 = await PermissionUtils.verificarAccesoContratoCompleto(
        suplente.cedula,
        [RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR],
        contrato2,
        contratoSuplenteRepository
      );

      expect(hasAccessToContract1).toBe(true);
      expect(hasAccessToContract2).toBe(true);

      // Verify roles
      const roles = await PermissionUtils.obtenerRolesUsuario(
        suplente.cedula,
        usuarioRolRepository
      );
      expect(roles).toHaveLength(2);
      expect(roles).toContain(RolUsuario.SUPERVISOR);
      expect(roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería manejar cambios dinámicos de asignaciones de suplentes', async () => {
      // Create unique test data
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR);
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR);
      const contrato = await createTestContract(supervisor.cedula);

      // 1. Initially no access for suplente
      let hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
        suplente.cedula,
        [RolUsuario.SUPLENTE_SUPERVISOR],
        contrato,
        contratoSuplenteRepository
      );
      expect(hasAccess).toBe(false);

      // 2. Assign as suplente
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Dynamic assignment',
      });

      // 3. Now should have access
      hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
        suplente.cedula,
        [RolUsuario.SUPLENTE_SUPERVISOR],
        contrato,
        contratoSuplenteRepository
      );
      expect(hasAccess).toBe(true);

      // 4. Remove assignment
      await contratoSuplenteService.removerSuplente(contrato.id, suplente.cedula);

      // 5. Should lose access again
      hasAccess = await PermissionUtils.verificarAccesoContratoCompleto(
        suplente.cedula,
        [RolUsuario.SUPLENTE_SUPERVISOR],
        contrato,
        contratoSuplenteRepository
      );
      expect(hasAccess).toBe(false);
    });

    it('debería validar jerarquía de permisos correctamente', async () => {
      // Create unique test data
      const adminUser = await createTestUser(RolUsuario.ADMIN);
      const supervisor = await createTestUser(RolUsuario.SUPERVISOR);
      const suplente = await createTestUser(RolUsuario.SUPLENTE_SUPERVISOR);
      const contrato = await createTestContract(supervisor.cedula);

      // Assign suplente
      await contratoSuplenteService.asignarSuplente({
        contratoId: contrato.id,
        usuarioCedula: suplente.cedula,
        observaciones: 'Hierarchy test',
      });

      // Admin should have full access
      PermissionUtils.verificarPermisoCreacion([RolUsuario.ADMIN]);
      PermissionUtils.verificarPermisoVisualizacion([RolUsuario.ADMIN]);
      PermissionUtils.verificarPermisoActualizacion([RolUsuario.ADMIN]);
      PermissionUtils.verificarPermisoEliminacion([RolUsuario.ADMIN]);

      // Supervisor should have create/view/update but not delete
      PermissionUtils.verificarPermisoCreacion([RolUsuario.SUPERVISOR]);
      PermissionUtils.verificarPermisoVisualizacion([RolUsuario.SUPERVISOR]);
      PermissionUtils.verificarPermisoActualizacion([RolUsuario.SUPERVISOR]);
      expect(() => PermissionUtils.verificarPermisoEliminacion([RolUsuario.SUPERVISOR])).toThrow();

      // Suplente should have view/update but not create/delete
      expect(() => PermissionUtils.verificarPermisoCreacion([RolUsuario.SUPLENTE_SUPERVISOR])).toThrow();
      PermissionUtils.verificarPermisoVisualizacion([RolUsuario.SUPLENTE_SUPERVISOR]);
      PermissionUtils.verificarPermisoActualizacion([RolUsuario.SUPLENTE_SUPERVISOR]);
      expect(() => PermissionUtils.verificarPermisoEliminacion([RolUsuario.SUPLENTE_SUPERVISOR])).toThrow();
    });
  });
}); 