import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsuarioRol } from './usuario-rol.entity';
import { Usuario, RolUsuario } from './usuario.entity';

/**
 * Servicio para gestionar la asignación de roles múltiples a usuarios
 */
@Injectable()
export class UsuarioRolService {
  constructor(
    @InjectRepository(UsuarioRol)
    private readonly usuarioRolRepository: Repository<UsuarioRol>,
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>
  ) {}

  /**
   * Asigna un rol a un usuario
   * @param usuarioCedula - Cédula del usuario
   * @param rol - Rol a asignar
   * @throws ConflictException si el usuario ya tiene ese rol
   * @throws NotFoundException si el usuario no existe
   */
  async asignarRol(usuarioCedula: string, rol: RolUsuario): Promise<UsuarioRol> {
    // Verificar que el usuario existe
    const usuario = await this.usuarioRepository.findOne({
      where: { cedula: usuarioCedula }
    });

    if (!usuario) {
      throw new NotFoundException(`Usuario con cédula ${usuarioCedula} no encontrado`);
    }

    // Verificar que el usuario no tenga ya ese rol
    const rolExistente = await this.usuarioRolRepository.findOne({
      where: { usuarioCedula, rol }
    });

    if (rolExistente) {
      throw new ConflictException(`El usuario ya tiene el rol ${rol}`);
    }

    // Crear y guardar la asignación de rol
    const usuarioRol = this.usuarioRolRepository.create({
      usuarioCedula,
      rol
    });

    return await this.usuarioRolRepository.save(usuarioRol);
  }

  /**
   * Remueve un rol de un usuario
   * @param usuarioCedula - Cédula del usuario
   * @param rol - Rol a remover
   * @throws NotFoundException si el usuario no tiene ese rol
   */
  async removerRol(usuarioCedula: string, rol: RolUsuario): Promise<void> {
    const usuarioRol = await this.usuarioRolRepository.findOne({
      where: { usuarioCedula, rol }
    });

    if (!usuarioRol) {
      throw new NotFoundException(`El usuario no tiene el rol ${rol}`);
    }

    await this.usuarioRolRepository.remove(usuarioRol);
  }

  /**
   * Obtiene todos los roles de un usuario
   * @param usuarioCedula - Cédula del usuario
   * @returns Array de roles del usuario
   */
  async obtenerRolesUsuario(usuarioCedula: string): Promise<RolUsuario[]> {
    const usuarioRoles = await this.usuarioRolRepository.find({
      where: { usuarioCedula }
    });

    return usuarioRoles.map(ur => ur.rol);
  }

  /**
   * Obtiene todos los usuarios con un rol específico
   * @param rol - Rol a buscar
   * @returns Array de cédulas de usuarios con ese rol
   */
  async obtenerUsuariosPorRol(rol: RolUsuario): Promise<string[]> {
    const usuarioRoles = await this.usuarioRolRepository.find({
      where: { rol }
    });

    return usuarioRoles.map(ur => ur.usuarioCedula);
  }

  /**
   * Reemplaza todos los roles de un usuario con nuevos roles
   * @param usuarioCedula - Cédula del usuario
   * @param nuevosRoles - Array de nuevos roles
   * @throws NotFoundException si el usuario no existe
   * @throws BadRequestException si no se proporcionan roles
   */
  async establecerRoles(usuarioCedula: string, nuevosRoles: RolUsuario[]): Promise<UsuarioRol[]> {
    if (!nuevosRoles || nuevosRoles.length === 0) {
      throw new BadRequestException('Debe proporcionar al menos un rol');
    }

    // Verificar que el usuario existe
    const usuario = await this.usuarioRepository.findOne({
      where: { cedula: usuarioCedula }
    });

    if (!usuario) {
      throw new NotFoundException(`Usuario con cédula ${usuarioCedula} no encontrado`);
    }

    // Eliminar todos los roles actuales del usuario
    await this.usuarioRolRepository.delete({ usuarioCedula });

    // Crear las nuevas asignaciones de roles
    const nuevasAsignaciones = nuevosRoles.map(rol => 
      this.usuarioRolRepository.create({ usuarioCedula, rol })
    );

    return await this.usuarioRolRepository.save(nuevasAsignaciones);
  }

  /**
   * Verifica si un usuario tiene un rol específico
   * @param usuarioCedula - Cédula del usuario
   * @param rol - Rol a verificar
   * @returns true si el usuario tiene el rol, false si no
   */
  async usuarioTieneRol(usuarioCedula: string, rol: RolUsuario): Promise<boolean> {
    const usuarioRol = await this.usuarioRolRepository.findOne({
      where: { usuarioCedula, rol }
    });

    return !!usuarioRol;
  }
} 