import { ForbiddenException } from '@nestjs/common';
import { RolUsuario } from '../../usuarios/usuario.entity';
import { Repository } from 'typeorm';
import { Contrato } from '../../contratos/contrato.entity';
import { ContratoSuplente } from '../../contratos/contrato-suplente.entity';
import { UsuarioRol } from '../../usuarios/usuario-rol.entity';

/**
 * Utilidad para verificar permisos de acceso basados en el contrato y múltiples roles
 */
export class PermissionUtils {
  /**
   * Roles efectivos para autorización: primero los de BD; si no hay filas en
   * TBL_USUARIO_ROLES, usa el rol del JWT/columna USU_ROL (no usar `roles || [rol]`:
   * un array vacío es truthy y silenciaría el fallback).
   */
  static resolveEffectiveRoles(user: {
    roles?: RolUsuario[];
    rol?: RolUsuario;
  }): RolUsuario[] {
    const fromDb = Array.isArray(user.roles) ? user.roles : [];
    if (fromDb.length > 0) {
      return fromDb;
    }
    return user.rol != null ? [user.rol] : [];
  }

  /**
   * Obtiene todos los roles de un usuario desde la base de datos
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRolRepository - Repositorio de usuario roles
   * @returns Array de roles del usuario
   */
  static async obtenerRolesUsuario(
    usuarioCedula: string,
    usuarioRolRepository: Repository<UsuarioRol>
  ): Promise<RolUsuario[]> {
    const usuarioRoles = await usuarioRolRepository.find({
      where: { usuarioCedula }
    });
    
    return usuarioRoles.map(ur => ur.rol);
  }
  /**
   * Verifica si un usuario tiene acceso a un contrato específico
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Array de roles del usuario
   * @param contrato - Contrato a verificar
   * @returns true si tiene acceso, false si no
   */
  static verificarAccesoContrato(
    usuarioCedula: string,
    usuarioRoles: RolUsuario[],
    contrato: Contrato
  ): boolean {
    // ADMIN siempre tiene acceso
    if (usuarioRoles.includes(RolUsuario.ADMIN)) return true;
    
    // SUPERVISOR tiene acceso a sus contratos asignados
    if (usuarioRoles.includes(RolUsuario.SUPERVISOR) && contrato.usuarioCedula === usuarioCedula) {
      return true;
    }
    
    return false;
  }

  /**
   * Verifica si un usuario tiene acceso a un contrato específico incluyendo asignaciones como suplente
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Array de roles del usuario
   * @param contrato - Contrato a verificar
   * @param contratoSuplenteRepository - Repositorio de contrato suplentes
   * @returns true si tiene acceso, false si no
   */
  static async verificarAccesoContratoCompleto(
    usuarioCedula: string,
    usuarioRoles: RolUsuario[],
    contrato: Contrato,
    contratoSuplenteRepository: Repository<ContratoSuplente>
  ): Promise<boolean> {
    // Verificar acceso básico (admin o supervisor asignado)
    if (this.verificarAccesoContrato(usuarioCedula, usuarioRoles, contrato)) {
      return true;
    }
    
    // SUPLENTE_SUPERVISOR tiene acceso a contratos donde está asignado como suplente
    if (usuarioRoles.includes(RolUsuario.SUPLENTE_SUPERVISOR)) {
      const asignacionSuplente = await contratoSuplenteRepository.findOne({
        where: { 
          contratoId: contrato.id, 
          usuarioCedula,
          activo: true 
        }
      });
      return !!asignacionSuplente;
    }
    
    return false;
  }

  /**
   * Verifica si un usuario tiene acceso a un contrato por ID
   * @param contratoId - ID del contrato
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Array de roles del usuario
   * @param contratoRepository - Repositorio de contratos
   * @param contratoSuplenteRepository - Repositorio de contrato suplentes (opcional)
   * @throws ForbiddenException si el usuario no tiene acceso
   */
  static async verificarAccesoContratoById(
    contratoId: number,
    usuarioCedula: string,
    usuarioRoles: RolUsuario[],
    contratoRepository: Repository<Contrato>,
    contratoSuplenteRepository?: Repository<ContratoSuplente>
  ): Promise<void> {
    if (usuarioRoles.includes(RolUsuario.ADMIN)) return;

    const contrato = await contratoRepository.findOne({
      where: { id: contratoId }
    });

    if (!contrato) {
      throw new ForbiddenException('Contrato no encontrado');
    }

    // Si no se proporciona repositorio de suplentes, usar verificación básica
    if (!contratoSuplenteRepository) {
      if (!this.verificarAccesoContrato(usuarioCedula, usuarioRoles, contrato)) {
        throw new ForbiddenException('No tienes acceso a este contrato');
      }
      return;
    }

    // Verificación completa incluyendo suplentes
    const tieneAcceso = await this.verificarAccesoContratoCompleto(
      usuarioCedula, 
      usuarioRoles, 
      contrato, 
      contratoSuplenteRepository
    );

    if (!tieneAcceso) {
      throw new ForbiddenException('No tienes acceso a este contrato');
    }
  }

  /**
   * Verifica si un usuario tiene acceso a una entidad relacionada con un contrato
   * @param contratoId - ID del contrato
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Array de roles del usuario
   * @param contratoRepository - Repositorio de contratos
   * @param contratoSuplenteRepository - Repositorio de contrato suplentes (opcional)
   * @throws ForbiddenException si el usuario no tiene acceso
   */
  static async verificarAccesoEntidad<T>(
    contratoId: number,
    usuarioCedula: string,
    usuarioRoles: RolUsuario[],
    contratoRepository: Repository<Contrato>,
    contratoSuplenteRepository?: Repository<ContratoSuplente>
  ): Promise<void> {
    await this.verificarAccesoContratoById(
      contratoId,
      usuarioCedula,
      usuarioRoles,
      contratoRepository,
      contratoSuplenteRepository
    );
  }

  /**
   * Verifica si un usuario tiene permiso para crear registros
   * @param usuarioRoles - Array de roles del usuario
   * @throws ForbiddenException si el usuario no tiene permiso
   */
  static verificarPermisoCreacion(usuarioRoles: RolUsuario[]): void {
    if (!usuarioRoles.includes(RolUsuario.ADMIN) && 
        !usuarioRoles.includes(RolUsuario.SUPERVISOR)) {
      throw new ForbiddenException('No tienes permisos para crear registros');
    }
  }

  /**
   * Verifica si un usuario tiene permiso para eliminar registros
   * @param usuarioRoles - Array de roles del usuario
   * @throws ForbiddenException si el usuario no tiene permiso
   */
  static verificarPermisoEliminacion(usuarioRoles: RolUsuario[]): void {
    if (!usuarioRoles.includes(RolUsuario.ADMIN)) {
      throw new ForbiddenException('Solo los administradores pueden eliminar registros');
    }
  }

  /**
   * Verifica si un usuario tiene permiso para actualizar registros
   * @param usuarioRoles - Array de roles del usuario
   * @throws ForbiddenException si el usuario no tiene permiso
   */
  static verificarPermisoActualizacion(usuarioRoles: RolUsuario[]): void {
    if (!usuarioRoles.includes(RolUsuario.ADMIN) && 
        !usuarioRoles.includes(RolUsuario.SUPERVISOR)) {
      throw new ForbiddenException('No tienes permisos para actualizar registros');
    }
  }

  /**
   * Verifica si un usuario tiene permiso para ver registros
   * @param usuarioRoles - Array de roles del usuario
   * @throws ForbiddenException si el usuario no tiene permiso
   */
  static verificarPermisoVisualizacion(usuarioRoles: RolUsuario[]): void {
    if (!usuarioRoles.includes(RolUsuario.ADMIN) && 
        !usuarioRoles.includes(RolUsuario.SUPERVISOR) &&
        !usuarioRoles.includes(RolUsuario.SUPLENTE_SUPERVISOR)) {
      throw new ForbiddenException('No tienes permisos para ver este recurso');
    }
  }
} 