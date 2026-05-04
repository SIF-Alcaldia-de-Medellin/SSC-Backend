/**
 * Tests de integración para ContratoSuplenteService
 * Verifica la funcionalidad de asignación de suplentes a contratos
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { ContratoSuplenteService, CreateContratoSuplenteDto } from './contrato-suplente.service';
import { ContratoSuplente } from './contrato-suplente.entity';
import { Contrato } from './contrato.entity';
import { Usuario, RolUsuario } from '../usuarios/usuario.entity';
import { UsuarioRolService } from '../usuarios/usuario-rol.service';
import { UsuarioRol } from '../usuarios/usuario-rol.entity';
import { TestUtils, beforeEachTest, afterAllTests, seedTestData, TEST_USERS, TEST_CONTRACTS } from '../test/test.utils';

describe('🏗️ ContratoSuplenteService - Integration Tests', () => {
  let service: ContratoSuplenteService;
  let contratoSuplenteRepository: Repository<ContratoSuplente>;
  let contratoRepository: Repository<Contrato>;
  let usuarioRepository: Repository<Usuario>;
  let usuarioRolService: UsuarioRolService;
  let dataSource: DataSource;
  let contrato1: Contrato;
  let contrato2: Contrato;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
    
    const module: TestingModule = await Test.createTestingModule({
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
    }).compile();

    service = module.get<ContratoSuplenteService>(ContratoSuplenteService);
    contratoSuplenteRepository = module.get<Repository<ContratoSuplente>>(getRepositoryToken(ContratoSuplente));
    contratoRepository = module.get<Repository<Contrato>>(getRepositoryToken(Contrato));
    usuarioRepository = module.get<Repository<Usuario>>(getRepositoryToken(Usuario));
    usuarioRolService = module.get<UsuarioRolService>(UsuarioRolService);
  });

  beforeEach(async () => {
    await beforeEachTest();
    await seedTestData(dataSource);
    
    // Obtener los contratos ya creados por seedTestData (buscar dinámicamente)
    const contratos = await contratoRepository.find();
    contrato1 = contratos.find(c => c.programa === 'Programa Test')!;
    contrato2 = contratos.find(c => c.programa === 'Programa Test 2')!;

    // Asignar rol de suplente a los usuarios de prueba (solo si no los tienen ya)
    const supleRoles = await usuarioRolService.obtenerRolesUsuario(TEST_USERS.suplente.cedula);
    const supervisorRoles = await usuarioRolService.obtenerRolesUsuario(TEST_USERS.supervisor.cedula);
    
    if (!supleRoles.includes(RolUsuario.SUPLENTE_SUPERVISOR)) {
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
    }
    if (!supervisorRoles.includes(RolUsuario.SUPERVISOR)) {
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPERVISOR);
    }
  });

  afterAll(async () => {
    await afterAllTests();
  });

  describe('✅ Asignación de Suplentes', () => {
    it('debería asignar un suplente a un contrato correctamente', async () => {
      // Preparar: Asignar rol suplente al usuario
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

             const createDto: CreateContratoSuplenteDto = {
         contratoId: contrato1.id,
         usuarioCedula: TEST_USERS.suplente.cedula,
         observaciones: 'Asignación de prueba'
       };

       const resultado = await service.asignarSuplente(createDto);

       expect(resultado).toBeDefined();
       expect(resultado.contratoId).toBe(createDto.contratoId);
       expect(resultado.usuarioCedula).toBe(createDto.usuarioCedula);
       expect(resultado.observaciones).toBe(createDto.observaciones);
       expect(resultado.activo).toBe(true);
       expect(resultado.createdAt).toBeInstanceOf(Date);

       // Verificar en base de datos
       const suplenteEnBD = await contratoSuplenteRepository.findOne({
         where: { 
           contratoId: createDto.contratoId, 
           usuarioCedula: createDto.usuarioCedula 
         }
       });
       expect(suplenteEnBD).toBeDefined();
       expect(suplenteEnBD!.activo).toBe(true);
    });

    it('debería fallar al asignar suplente a contrato inexistente', async () => {
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      const createDto: CreateContratoSuplenteDto = {
        contratoId: 99999, // Contrato inexistente
        usuarioCedula: TEST_USERS.suplente.cedula
      };

      await expect(service.asignarSuplente(createDto))
        .rejects
        .toThrow(NotFoundException);
    });

    it('debería fallar al asignar usuario inexistente como suplente', async () => {
      const createDto: CreateContratoSuplenteDto = {
        contratoId: contrato1.id,
        usuarioCedula: '99999999' // Usuario inexistente
      };

      await expect(service.asignarSuplente(createDto))
        .rejects
        .toThrow(NotFoundException);
    });

    it('debería fallar al asignar usuario sin rol de suplente', async () => {
      const createDto: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.admin.cedula // Admin no tiene rol de suplente
      };

      await expect(service.asignarSuplente(createDto))
        .rejects
        .toThrow(BadRequestException);
    });

    it('debería prevenir asignación duplicada de suplente', async () => {
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      const createDto: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula
      };

      // Primera asignación
      await service.asignarSuplente(createDto);

      // Segunda asignación (debe fallar)
      await expect(service.asignarSuplente(createDto))
        .rejects
        .toThrow(ConflictException);
    });

    it('debería permitir asignar el mismo usuario a diferentes contratos', async () => {
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // Asignar a primer contrato
      const createDto1: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula
      };
      const resultado1 = await service.asignarSuplente(createDto1);

      // Asignar a segundo contrato
      const createDto2: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato2.id,
        usuarioCedula: TEST_USERS.suplente.cedula
      };
      const resultado2 = await service.asignarSuplente(createDto2);

      expect(resultado1.contratoId).toBe(TEST_CONTRACTS.contrato1.id);
      expect(resultado2.contratoId).toBe(TEST_CONTRACTS.contrato2.id);
      expect(resultado1.usuarioCedula).toBe(resultado2.usuarioCedula);
    });

    it('debería permitir asignar diferentes usuarios al mismo contrato', async () => {
      // Preparar dos usuarios con rol suplente
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // Asignar primer suplente
      const createDto1: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula
      };
      const resultado1 = await service.asignarSuplente(createDto1);

      // Asignar segundo suplente
      const createDto2: CreateContratoSuplenteDto = {
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.supervisor.cedula
      };
      const resultado2 = await service.asignarSuplente(createDto2);

      expect(resultado1.contratoId).toBe(resultado2.contratoId);
      expect(resultado1.usuarioCedula).toBe(TEST_USERS.suplente.cedula);
      expect(resultado2.usuarioCedula).toBe(TEST_USERS.supervisor.cedula);
    });
  });

  describe('🔍 Consulta de Asignaciones', () => {
    beforeEach(async () => {
      // Preparar datos de prueba
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // Crear asignaciones
      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Suplente principal'
      });

      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato2.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Suplente secundario'
      });
    });

    it('debería obtener todos los suplentes de un contrato', async () => {
      const suplentes = await service.obtenerSuplentesPorContrato(TEST_CONTRACTS.contrato1.id);

      expect(suplentes).toHaveLength(1);
      expect(suplentes[0].usuarioCedula).toBe(TEST_USERS.suplente.cedula);
      expect(suplentes[0].observaciones).toBe('Suplente principal');
      expect(suplentes[0].activo).toBe(true);
    });

    it('debería obtener todos los contratos donde un usuario es suplente', async () => {
      const contratos = await service.obtenerContratosPorSuplente(TEST_USERS.suplente.cedula);

      expect(contratos).toHaveLength(2);
      const contratoIds = contratos.map(c => c.contratoId);
      expect(contratoIds).toContain(TEST_CONTRACTS.contrato1.id);
      expect(contratoIds).toContain(TEST_CONTRACTS.contrato2.id);
    });

    it('debería retornar array vacío para contrato sin suplentes', async () => {
      // Crear un nuevo contrato sin suplentes
      const nuevoContrato = await contratoRepository.save({
        ...TEST_CONTRACTS.contrato1,
        id: undefined,
        numeroContrato: 'TEST-999999'
      });

      const suplentes = await service.obtenerSuplentesPorContrato(nuevoContrato.id);
      expect(suplentes).toHaveLength(0);
    });

    it('debería retornar array vacío para usuario que no es suplente de ningún contrato', async () => {
      const contratos = await service.obtenerContratosPorSuplente(TEST_USERS.admin.cedula);
      expect(contratos).toHaveLength(0);
    });

    it('debería verificar correctamente si un usuario es suplente de un contrato', async () => {
      const esSuplente = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);
      const noEsSuplente = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.admin.cedula);

      expect(esSuplente).toBe(true);
      expect(noEsSuplente).toBe(false);
    });
  });

  describe('❌ Desactivación de Asignaciones', () => {
    beforeEach(async () => {
      // Preparar datos de prueba
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Asignación de prueba'
      });
    });

    it('debería desactivar una asignación de suplente', async () => {
      await service.desactivarSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);

      // Verificar que la asignación está desactivada
      const esSuplente = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);
      expect(esSuplente).toBe(false);

      // Verificar que el registro existe pero está inactivo
      const asignacion = await contratoSuplenteRepository.findOne({
        where: { 
          contratoId: TEST_CONTRACTS.contrato1.id, 
          usuarioCedula: TEST_USERS.suplente.cedula 
        }
      });
      expect(asignacion).toBeDefined();
      expect(asignacion.activo).toBe(false);
    });

    it('debería fallar al desactivar asignación inexistente', async () => {
      await expect(service.desactivarSuplente(TEST_CONTRACTS.contrato2.id, TEST_USERS.suplente.cedula))
        .rejects
        .toThrow(NotFoundException);
    });

    it('debería reactivar una asignación desactivada', async () => {
      // Primero desactivar
      await service.desactivarSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);
      
      // Luego reactivar
      await service.reactivarSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);

      // Verificar que está activa nuevamente
      const esSuplente = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);
      expect(esSuplente).toBe(true);
    });
  });

  describe('📊 Casos de Uso Complejos', () => {
    it('debería manejar flujo completo de gestión de suplentes', async () => {
      // 1. Asignar rol de suplente al usuario
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // 2. Verificar que inicialmente no es suplente de ningún contrato
      let contratos = await service.obtenerContratosPorSuplente(TEST_USERS.suplente.cedula);
      expect(contratos).toHaveLength(0);

      // 3. Asignar como suplente a múltiples contratos
      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Primer contrato'
      });

      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato2.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Segundo contrato'
      });

      // 4. Verificar que es suplente de ambos contratos
      contratos = await service.obtenerContratosPorSuplente(TEST_USERS.suplente.cedula);
      expect(contratos).toHaveLength(2);

      // 5. Desactivar una asignación
      await service.desactivarSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);

      // 6. Verificar que solo queda activo en un contrato
      contratos = await service.obtenerContratosPorSuplente(TEST_USERS.suplente.cedula);
      expect(contratos).toHaveLength(1);
      expect(contratos[0].contratoId).toBe(TEST_CONTRACTS.contrato2.id);

      // 7. Reactivar la asignación
      await service.reactivarSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);

      // 8. Verificar que está activo en ambos nuevamente
      contratos = await service.obtenerContratosPorSuplente(TEST_USERS.suplente.cedula);
      expect(contratos).toHaveLength(2);
    });

    it('debería manejar múltiples suplentes por contrato correctamente', async () => {
      // Preparar múltiples usuarios con rol suplente
      await usuarioRolService.asignarRol(TEST_USERS.suplente.cedula, RolUsuario.SUPLENTE_SUPERVISOR);
      await usuarioRolService.asignarRol(TEST_USERS.supervisor.cedula, RolUsuario.SUPLENTE_SUPERVISOR);

      // Asignar ambos usuarios como suplentes del mismo contrato
      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.suplente.cedula,
        observaciones: 'Suplente principal'
      });

      await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: TEST_USERS.supervisor.cedula,
        observaciones: 'Suplente secundario'
      });

      // Verificar que el contrato tiene dos suplentes
      const suplentes = await service.obtenerSuplentesPorContrato(TEST_CONTRACTS.contrato1.id);
      expect(suplentes).toHaveLength(2);

      const cedulasSuplentes = suplentes.map(s => s.usuarioCedula);
      expect(cedulasSuplentes).toContain(TEST_USERS.suplente.cedula);
      expect(cedulasSuplentes).toContain(TEST_USERS.supervisor.cedula);

      // Verificar que ambos usuarios aparecen como suplentes del contrato
      const esSuplente1 = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.suplente.cedula);
      const esSuplente2 = await service.esSuplente(TEST_CONTRACTS.contrato1.id, TEST_USERS.supervisor.cedula);

      expect(esSuplente1).toBe(true);
      expect(esSuplente2).toBe(true);
    });

    it('debería validar permisos correctamente en diferentes escenarios', async () => {
      // Solo usuarios con rol SUPLENTE_SUPERVISOR pueden ser asignados
      const usuarioSinRol = TEST_USERS.admin.cedula;
      const usuarioConRol = TEST_USERS.suplente.cedula;

      await usuarioRolService.asignarRol(usuarioConRol, RolUsuario.SUPLENTE_SUPERVISOR);

      // Usuario sin rol no puede ser asignado
      await expect(service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: usuarioSinRol
      })).rejects.toThrow(BadRequestException);

      // Usuario con rol sí puede ser asignado
      const resultado = await service.asignarSuplente({
        contratoId: TEST_CONTRACTS.contrato1.id,
        usuarioCedula: usuarioConRol
      });

      expect(resultado).toBeDefined();
      expect(resultado.usuarioCedula).toBe(usuarioConRol);
    });
  });
}); 