import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contrato } from './contrato.entity';
import { CreateContratoDto } from './dto/create-contrato.dto';
import { ContratoResponseDto } from './dto/contrato.response.dto';
import { RolUsuario } from '../usuarios/usuario.entity';
import { PermissionUtils } from '../auth/utils/permission.utils';

/**
 * Servicio para la gestión de contratos
 */
@Injectable()
export class ContratosService {
  constructor(
    @InjectRepository(Contrato)
    private readonly contratoRepository: Repository<Contrato>,
  ) {}

  /**
   * Verifica si el usuario es administrador
   */
  private verificarAdmin(usuarioRoles: RolUsuario[], operacion: string): void {
    if (!usuarioRoles.includes(RolUsuario.ADMIN)) {
      throw new ForbiddenException(`Solo los administradores pueden ${operacion} contratos`);
    }
  }

  /**
   * Transforma una entidad Contrato en un DTO de respuesta
   */
  private toResponseDto(contrato: Contrato): ContratoResponseDto {
    const { supervisor, cuos, ...contratoData } = contrato;
    return {
      ...contratoData,
      supervisor: {
        cedula: supervisor?.cedula || '',
        nombre: supervisor?.nombre || '',
        email: supervisor?.email || ''
      }
    };
  }

  /**
   * Crea un nuevo contrato
   * 
   * @param createContratoDto - Datos del contrato a crear
   * @param usuarioRoles - Roles del usuario que crea el contrato
   * @returns El contrato creado
   * @throws ForbiddenException si el usuario no tiene permiso para crear un contrato
   * @throws ConflictException si el número de contrato ya existe
   */
  async create(createContratoDto: CreateContratoDto, usuarioRoles: RolUsuario[]): Promise<ContratoResponseDto> {
    // Solo los administradores pueden crear contratos
    this.verificarAdmin(usuarioRoles, 'crear');

    const existingContrato = await this.contratoRepository.findOne({
      where: { numeroContrato: createContratoDto.numeroContrato }
    });

    if (existingContrato) {
      throw new ConflictException('El número de contrato ya existe');
    }

    const contrato = this.contratoRepository.create(createContratoDto);
    const savedContrato = await this.contratoRepository.save(contrato);
    return this.toResponseDto(savedContrato);
  }

  /**
   * Obtiene todos los contratos según los roles del usuario
   * 
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Roles del usuario
   * @returns Lista de contratos. Si es ADMIN retorna todos, si es SUPERVISOR solo sus contratos asignados
   */
  async findAll(usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<ContratoResponseDto[]> {
    // Verificar permiso de visualización
    PermissionUtils.verificarPermisoVisualizacion(usuarioRoles);

    if (usuarioRoles.includes(RolUsuario.ADMIN)) {
      const contratos = await this.contratoRepository.find({
        relations: ['supervisor']
      });
      return contratos.map(contrato => this.toResponseDto(contrato));
    }

    // Para supervisores, solo retornar sus contratos asignados
    const contratos = await this.contratoRepository.find({
      where: { usuarioCedula },
      relations: ['supervisor']
    });
    return contratos.map(contrato => this.toResponseDto(contrato));
  }

  /**
   * Obtiene un contrato por su ID
   * 
   * @param id - ID del contrato
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Roles del usuario
   * @returns El contrato encontrado
   * @throws NotFoundException si el contrato no existe
   * @throws ForbiddenException si el usuario no tiene acceso al contrato
   */
  async findOne(id: number, usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<ContratoResponseDto> {
    // Verificar permiso de visualización
    PermissionUtils.verificarPermisoVisualizacion(usuarioRoles);

    const contrato = await this.contratoRepository.findOne({
      where: { id },
      relations: ['supervisor']
    });

    if (!contrato) {
      throw new NotFoundException('Contrato no encontrado');
    }

    // Verificar acceso al contrato
    if (!PermissionUtils.verificarAccesoContrato(usuarioCedula, usuarioRoles, contrato)) {
      throw new ForbiddenException('No tienes acceso a este contrato');
    }

    return this.toResponseDto(contrato);
  }

  /**
   * Obtiene un contrato por su ID sin convertirlo a DTO
   */
  private async findOneEntity(id: number, usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<Contrato> {
    const contrato = await this.contratoRepository.findOne({
      where: { id },
      relations: ['supervisor']
    });

    if (!contrato) {
      throw new NotFoundException('Contrato no encontrado');
    }

    // Verificar acceso al contrato
    if (!PermissionUtils.verificarAccesoContrato(usuarioCedula, usuarioRoles, contrato)) {
      throw new ForbiddenException('No tienes acceso a este contrato');
    }

    return contrato;
  }

  /**
   * Actualiza un contrato
   * 
   * @param id - ID del contrato a actualizar
   * @param updateContratoDto - Datos actualizados del contrato
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Roles del usuario
   * @returns El contrato actualizado
   * @throws NotFoundException si el contrato no existe
   * @throws ForbiddenException si el usuario no tiene acceso al contrato
   */
  async update(
    id: number, 
    updateContratoDto: Partial<CreateContratoDto>,
    usuarioCedula: string,
    usuarioRoles: RolUsuario[]
  ): Promise<ContratoResponseDto> {
    // Solo los administradores pueden actualizar contratos
    this.verificarAdmin(usuarioRoles, 'actualizar');

    const contrato = await this.findOneEntity(id, usuarioCedula, usuarioRoles);

    // Si se está actualizando el número de contrato, verificar que no exista
    if (updateContratoDto.numeroContrato && 
        updateContratoDto.numeroContrato !== contrato.numeroContrato) {
      const existingContrato = await this.contratoRepository.findOne({
        where: { numeroContrato: updateContratoDto.numeroContrato }
      });

      if (existingContrato) {
        throw new ConflictException('El número de contrato ya existe');
      }
    }

    Object.assign(contrato, updateContratoDto);
    const updatedContrato = await this.contratoRepository.save(contrato);
    return this.toResponseDto(updatedContrato);
  }

  /**
   * Elimina un contrato
   * 
   * @param id - ID del contrato a eliminar
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Roles del usuario
   * @throws ForbiddenException si el usuario no tiene permiso para eliminar el contrato
   */
  async remove(id: number, usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<void> {
    // Solo los administradores pueden eliminar contratos
    this.verificarAdmin(usuarioRoles, 'eliminar');

    const contrato = await this.findOneEntity(id, usuarioCedula, usuarioRoles);
    await this.contratoRepository.remove(contrato);
  }

  /**
   * Busca contratos por supervisor
   * 
   * @param usuarioCedula - Cédula del supervisor
   * @param usuarioRoles - Roles del usuario que realiza la consulta
   * @returns Lista de contratos asignados al supervisor
   */
  async findByUsuario(usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<ContratoResponseDto[]> {
    // Verificar permiso de visualización
    PermissionUtils.verificarPermisoVisualizacion(usuarioRoles);

    // Los supervisores solo pueden ver sus propios contratos
    if (usuarioRoles.includes(RolUsuario.SUPERVISOR) && !usuarioRoles.includes(RolUsuario.ADMIN)) {
      // Lógica para supervisores sin privilegios de admin
    }

    const contratos = await this.contratoRepository.find({
      where: { usuarioCedula },
      relations: ['supervisor']
    });
    return contratos.map(contrato => this.toResponseDto(contrato));
  }

  /**
   * Obtiene un contrato por su número
   * 
   * @param numeroContrato - Número del contrato
   * @param usuarioCedula - Cédula del usuario
   * @param usuarioRoles - Roles del usuario
   * @returns El contrato encontrado
   * @throws NotFoundException si el contrato no existe
   * @throws ForbiddenException si el usuario no tiene acceso al contrato
   */
  async findByNumero(numeroContrato: string, usuarioCedula: string, usuarioRoles: RolUsuario[]): Promise<ContratoResponseDto> {
    // Verificar permiso de visualización
    PermissionUtils.verificarPermisoVisualizacion(usuarioRoles);

    const contrato = await this.contratoRepository.findOne({
      where: { numeroContrato },
      relations: ['supervisor']
    });

    if (!contrato) {
      throw new NotFoundException('Contrato no encontrado');
    }

    // Verificar acceso al contrato
    if (!PermissionUtils.verificarAccesoContrato(usuarioCedula, usuarioRoles, contrato)) {
      throw new ForbiddenException('No tienes acceso a este contrato');
    }

    return this.toResponseDto(contrato);
  }
} 