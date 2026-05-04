import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ContratoSuplente } from './contrato-suplente.entity';
import { Contrato } from './contrato.entity';
import { Usuario, RolUsuario } from '../usuarios/usuario.entity';
import { UsuarioRolService } from '../usuarios/usuario-rol.service';

/**
 * DTO para crear asignación de suplente
 */
export interface CreateContratoSuplenteDto {
  contratoId: number;
  usuarioCedula: string;
  observaciones?: string;
}

/**
 * DTO para respuesta de contrato suplente
 */
export interface ContratoSuplenteResponseDto {
  contratoId: number;
  usuarioCedula: string;
  createdAt: Date;
  activo: boolean;
  observaciones?: string;
  contrato?: {
    numeroContrato: string;
    identificadorSimple: string;
    objeto: string;
  };
  suplente?: {
    cedula: string;
    nombre: string;
    email: string;
  };
}

/**
 * Servicio para gestionar asignaciones de suplentes a contratos
 */
@Injectable()
export class ContratoSuplenteService {
  constructor(
    @InjectRepository(ContratoSuplente)
    private readonly contratoSuplenteRepository: Repository<ContratoSuplente>,
    @InjectRepository(Contrato)
    private readonly contratoRepository: Repository<Contrato>,
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,
    private readonly usuarioRolService: UsuarioRolService
  ) {}

  /**
   * Asigna un suplente a un contrato
   * @param createDto - Datos para crear la asignación
   * @throws NotFoundException si el contrato o usuario no existe
   * @throws BadRequestException si el usuario no tiene rol de suplente
   * @throws ConflictException si la asignación ya existe
   */
  async asignarSuplente(createDto: CreateContratoSuplenteDto): Promise<ContratoSuplenteResponseDto> {
    const { contratoId, usuarioCedula, observaciones } = createDto;

    // Verificar que el contrato existe
    const contrato = await this.contratoRepository.findOne({
      where: { id: contratoId }
    });

    if (!contrato) {
      throw new NotFoundException(`Contrato con ID ${contratoId} no encontrado`);
    }

    // Verificar que el usuario existe
    const usuario = await this.usuarioRepository.findOne({
      where: { cedula: usuarioCedula }
    });

    if (!usuario) {
      throw new NotFoundException(`Usuario con cédula ${usuarioCedula} no encontrado`);
    }

    // Verificar que el usuario tiene rol de suplente supervisor
    const tieneRolSuplente = await this.usuarioRolService.usuarioTieneRol(
      usuarioCedula, 
      RolUsuario.SUPLENTE_SUPERVISOR
    );

    if (!tieneRolSuplente) {
      throw new BadRequestException(
        `El usuario debe tener el rol ${RolUsuario.SUPLENTE_SUPERVISOR} para ser asignado como suplente`
      );
    }

    // Verificar que la asignación no existe ya
    const asignacionExistente = await this.contratoSuplenteRepository.findOne({
      where: { contratoId, usuarioCedula, activo: true }
    });

    if (asignacionExistente) {
      throw new ConflictException('El usuario ya está asignado como suplente a este contrato');
    }

    // Crear la asignación
    const contratoSuplente = this.contratoSuplenteRepository.create({
      contratoId,
      usuarioCedula,
      observaciones,
      activo: true
    });

    const saved = await this.contratoSuplenteRepository.save(contratoSuplente);
    
    return this.toResponseDto(saved, contrato, usuario);
  }

  /**
   * Remueve un suplente de un contrato (marca como inactivo)
   * @param contratoId - ID del contrato
   * @param usuarioCedula - Cédula del suplente
   * @throws NotFoundException si la asignación no existe
   */
  async removerSuplente(contratoId: number, usuarioCedula: string): Promise<void> {
    const asignacion = await this.contratoSuplenteRepository.findOne({
      where: { contratoId, usuarioCedula, activo: true }
    });

    if (!asignacion) {
      throw new NotFoundException('La asignación de suplente no existe o ya está inactiva');
    }

    asignacion.activo = false;
    await this.contratoSuplenteRepository.save(asignacion);
  }

  /**
   * Obtiene todos los suplentes de un contrato
   * @param contratoId - ID del contrato
   * @returns Array de suplentes asignados al contrato
   */
  async obtenerSuplentesPorContrato(contratoId: number): Promise<ContratoSuplenteResponseDto[]> {
    const asignaciones = await this.contratoSuplenteRepository.find({
      where: { contratoId, activo: true },
      relations: ['contrato', 'suplente']
    });

    return asignaciones.map(asignacion => this.toResponseDto(
      asignacion,
      asignacion.contrato,
      asignacion.suplente
    ));
  }

  /**
   * Obtiene todos los contratos donde un usuario es suplente
   * @param usuarioCedula - Cédula del usuario
   * @returns Array de contratos donde el usuario es suplente
   */
  async obtenerContratosPorSuplente(usuarioCedula: string): Promise<ContratoSuplenteResponseDto[]> {
    const asignaciones = await this.contratoSuplenteRepository.find({
      where: { usuarioCedula, activo: true },
      relations: ['contrato', 'suplente']
    });

    return asignaciones.map(asignacion => this.toResponseDto(
      asignacion,
      asignacion.contrato,
      asignacion.suplente
    ));
  }

  /**
   * Verifica si un usuario es suplente de un contrato específico
   * @param contratoId - ID del contrato
   * @param usuarioCedula - Cédula del usuario
   * @returns true si es suplente, false si no
   */
  async esSuplente(contratoId: number, usuarioCedula: string): Promise<boolean> {
    const asignacion = await this.contratoSuplenteRepository.findOne({
      where: { contratoId, usuarioCedula, activo: true }
    });

    return !!asignacion;
  }

  /**
   * Convierte una entidad a DTO de respuesta
   */
  private toResponseDto(
    asignacion: ContratoSuplente,
    contrato?: Contrato,
    usuario?: Usuario
  ): ContratoSuplenteResponseDto {
    return {
      contratoId: asignacion.contratoId,
      usuarioCedula: asignacion.usuarioCedula,
      createdAt: asignacion.createdAt,
      activo: asignacion.activo,
      observaciones: asignacion.observaciones,
      contrato: contrato ? {
        numeroContrato: contrato.numeroContrato,
        identificadorSimple: contrato.identificadorSimple,
        objeto: contrato.objeto
      } : undefined,
      suplente: usuario ? {
        cedula: usuario.cedula,
        nombre: usuario.nombre,
        email: usuario.email
      } : undefined
    };
  }
} 