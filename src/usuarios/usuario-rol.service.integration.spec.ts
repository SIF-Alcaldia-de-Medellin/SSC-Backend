/**
 * Tests de integración para UsuarioRolService
 * Verifica la funcionalidad de asignación múltiple de roles
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { UsuarioRolService } from './usuario-rol.service';
import { UsuarioRol } from './usuario-rol.entity';
import { Usuario, RolUsuario } from './usuario.entity';
import { TestUtils, beforeEachTest, afterAllTests, seedTestData, TEST_USERS } from '../test/test.utils';

describe('🔧 UsuarioRolService - Integration Tests', () => {
  let service: UsuarioRolService;
  let usuarioRolRepository: Repository<UsuarioRol>;
  let usuarioRepository: Repository<Usuario>;
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
    
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuarioRolService,
        {
          provide: getRepositoryToken(UsuarioRol),
          useValue: dataSource.getRepository(UsuarioRol),
        },
        {
          provide: getRepositoryToken(Usuario),
          useValue: dataSource.getRepository(Usuario),
        },
      ],
    }).compile();

    service = module.get<UsuarioRolService>(UsuarioRolService);
    usuarioRolRepository = module.get<Repository<UsuarioRol>>(getRepositoryToken(UsuarioRol));
    usuarioRepository = module.get<Repository<Usuario>>(getRepositoryToken(Usuario));
  });

  beforeEach(async () => {
    await beforeEachTest();
    await seedTestData(dataSource);
  });

  afterAll(async () => {
    await afterAllTests();
  });

  describe('✅ Asignación de Roles', () => {
    it('debería asignar un rol a un usuario', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const rol = RolUsuario.SUPLENTE_SUPERVISOR;

      const resultado = await service.asignarRol(usuarioCedula, rol);

      expect(resultado).toBeDefined();
      expect(resultado.usuarioCedula).toBe(usuarioCedula);
      expect(resultado.rol).toBe(rol);
      expect(resultado.createdAt).toBeInstanceOf(Date);

      // Verificar en base de datos
      const rolEnBD = await usuarioRolRepository.findOne({
        where: { usuarioCedula, rol }
      });
      expect(rolEnBD).toBeDefined();
    });

    it('debería fallar al asignar rol a usuario inexistente', async () => {
      const usuarioInexistente = '99999999';
      const rol = RolUsuario.SUPERVISOR;

      await expect(service.asignarRol(usuarioInexistente, rol))
        .rejects
        .toThrow(NotFoundException);
    });

    it('debería prevenir asignación duplicada de rol', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const rol = RolUsuario.SUPLENTE_SUPERVISOR;

      // Primera asignación
      await service.asignarRol(usuarioCedula, rol);

      // Segunda asignación (debe fallar)
      await expect(service.asignarRol(usuarioCedula, rol))
        .rejects
        .toThrow(ConflictException);
    });

    it('debería permitir múltiples roles diferentes al mismo usuario', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;

      // Asignar SUPERVISOR
      const rol1 = await service.asignarRol(usuarioCedula, RolUsuario.SUPERVISOR);
      expect(rol1.rol).toBe(RolUsuario.SUPERVISOR);

      // Asignar SUPLENTE_SUPERVISOR
      const rol2 = await service.asignarRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
      expect(rol2.rol).toBe(RolUsuario.SUPLENTE_SUPERVISOR);

      // Verificar que ambos roles existen
      const roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(2);
      expect(roles).toContain(RolUsuario.SUPERVISOR);
      expect(roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });
  });

  describe('🔍 Consulta de Roles', () => {
    beforeEach(async () => {
      // Preparar datos de prueba
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      await service.asignarRol(usuarioCedula, RolUsuario.SUPERVISOR);
      await service.asignarRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería obtener todos los roles de un usuario', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const roles = await service.obtenerRolesUsuario(usuarioCedula);

      expect(roles).toHaveLength(2);
      expect(roles).toContain(RolUsuario.SUPERVISOR);
      expect(roles).toContain(RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería retornar array vacío para usuario sin roles adicionales', async () => {
      const usuarioCedula = TEST_USERS.admin.cedula; // Solo tiene rol básico
      const roles = await service.obtenerRolesUsuario(usuarioCedula);

      expect(roles).toHaveLength(0);
    });

    it('debería verificar correctamente si usuario tiene rol específico', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;

      const tieneSupervisor = await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPERVISOR);
      const tieneSuplente = await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
      const tieneAdmin = await service.usuarioTieneRol(usuarioCedula, RolUsuario.ADMIN);

      expect(tieneSupervisor).toBe(true);
      expect(tieneSuplente).toBe(true);
      expect(tieneAdmin).toBe(false);
    });
  });

  describe('❌ Eliminación de Roles', () => {
    beforeEach(async () => {
      // Preparar datos de prueba
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      await service.asignarRol(usuarioCedula, RolUsuario.SUPERVISOR);
      await service.asignarRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería eliminar un rol específico de un usuario', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const rolAEliminar = RolUsuario.SUPLENTE_SUPERVISOR;

      await service.removerRol(usuarioCedula, rolAEliminar);

      // Verificar que el rol fue eliminado
      const tieneRol = await service.usuarioTieneRol(usuarioCedula, rolAEliminar);
      expect(tieneRol).toBe(false);

      // Verificar que otros roles permanecen
      const tieneSupervisor = await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPERVISOR);
      expect(tieneSupervisor).toBe(true);
    });

    it('debería fallar al eliminar rol inexistente', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const rolInexistente = RolUsuario.ADMIN;

      await expect(service.removerRol(usuarioCedula, rolInexistente))
        .rejects
        .toThrow(NotFoundException);
    });

    it('debería eliminar todos los roles de un usuario', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;

      // Eliminar todos los roles usando el repositorio directamente
      await usuarioRolRepository.delete({ usuarioCedula });

      const roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(0);
    });
  });

  describe('🔄 Establecimiento de Roles', () => {
    it('debería reemplazar todos los roles con nuevos roles', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      
      // Asignar roles iniciales
      await service.asignarRol(usuarioCedula, RolUsuario.SUPERVISOR);
      
      // Establecer nuevos roles (reemplaza los existentes)
      const nuevosRoles = [RolUsuario.SUPLENTE_SUPERVISOR, RolUsuario.ADMIN];
      await service.establecerRoles(usuarioCedula, nuevosRoles);

      // Verificar usando el método de consulta
      const rolesActuales = await service.obtenerRolesUsuario(usuarioCedula);
      expect(rolesActuales).toHaveLength(2);
      expect(rolesActuales).toEqual(expect.arrayContaining(nuevosRoles));

      // Verificar que los roles anteriores fueron eliminados
      const tieneSupervisor = await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPERVISOR);
      expect(tieneSupervisor).toBe(false);

      // Verificar que los nuevos roles existen
      const tieneAdmin = await service.usuarioTieneRol(usuarioCedula, RolUsuario.ADMIN);
      const tieneSuplente = await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
      expect(tieneAdmin).toBe(true);
      expect(tieneSuplente).toBe(true);
    });

    it('debería fallar al establecer roles con array vacío', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;

      await expect(service.establecerRoles(usuarioCedula, []))
        .rejects
        .toThrow(BadRequestException);
    });

    it('debería fallar al establecer roles para usuario inexistente', async () => {
      const usuarioInexistente = '99999999';
      const roles = [RolUsuario.SUPERVISOR];

      await expect(service.establecerRoles(usuarioInexistente, roles))
        .rejects
        .toThrow(NotFoundException);
    });
  });

  describe('👥 Obtener Usuarios por Rol', () => {
    beforeEach(async () => {
      // Preparar datos de prueba con múltiples usuarios y roles
      await service.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPERVISOR);
      await service.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      await service.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
    });

    it('debería obtener todos los usuarios con rol específico', async () => {
      const usuariosConRolSuplente = await service.obtenerUsuariosPorRol(RolUsuario.SUPLENTE_SUPERVISOR);

      expect(usuariosConRolSuplente).toHaveLength(2);
      expect(usuariosConRolSuplente).toEqual(
        expect.arrayContaining([TEST_USERS.supervisor.cedula, TEST_USERS.suplente.cedula])
      );
    });

    it('debería retornar array vacío para rol sin usuarios', async () => {
      // Eliminar todos los roles ADMIN primero usando el repositorio
      await usuarioRolRepository.delete({ usuarioCedula: TEST_USERS.admin.cedula });
      
      const usuariosAdmin = await service.obtenerUsuariosPorRol(RolUsuario.ADMIN);
      expect(usuariosAdmin).toHaveLength(0);
    });
  });

  describe('📊 Casos de Uso Complejos', () => {
    it('debería manejar flujo completo de gestión de roles múltiples', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;

      // 1. Usuario inicia sin roles adicionales
      let roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(0);

      // 2. Asignar rol de supervisor
      await service.asignarRol(usuarioCedula, RolUsuario.SUPERVISOR);
      roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(1);

      // 3. Agregar rol de suplente
      await service.asignarRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR);
      roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(2);

      // 4. Verificar que tiene ambos roles
      expect(await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPERVISOR)).toBe(true);
      expect(await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR)).toBe(true);

      // 5. Cambiar a solo rol admin
      await service.establecerRoles(usuarioCedula, [RolUsuario.ADMIN]);
      roles = await service.obtenerRolesUsuario(usuarioCedula);
      expect(roles).toHaveLength(1);
      expect(roles[0]).toBe(RolUsuario.ADMIN);

      // 6. Verificar que roles anteriores fueron eliminados
      expect(await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPERVISOR)).toBe(false);
      expect(await service.usuarioTieneRol(usuarioCedula, RolUsuario.SUPLENTE_SUPERVISOR)).toBe(false);
    });

    it('debería manejar asignaciones concurrentes correctamente', async () => {
      const usuarioCedula = TEST_USERS.supervisor.cedula;
      const roles = [RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR, RolUsuario.ADMIN];

      // Asignar múltiples roles de forma concurrente
      const promesas = roles.map(rol => service.asignarRol(usuarioCedula, rol));
      await Promise.all(promesas);

      // Verificar que todos los roles fueron asignados
      const rolesAsignados = await service.obtenerRolesUsuario(usuarioCedula);
      expect(rolesAsignados).toHaveLength(3);
      expect(rolesAsignados).toEqual(expect.arrayContaining(roles));
    });
  });
}); 