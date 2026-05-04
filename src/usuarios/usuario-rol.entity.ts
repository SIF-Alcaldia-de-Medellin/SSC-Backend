import { Entity, Column, PrimaryColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Usuario, RolUsuario } from './usuario.entity';

/**
 * Entidad que representa la tabla TBL_USUARIO_ROLES
 * 
 * Permite asignar múltiples roles a un mismo usuario
 * Un usuario puede ser SUPERVISOR y SUPLENTE_SUPERVISOR simultáneamente
 */
@Entity({ schema: 'SSC', name: 'TBL_USUARIO_ROLES' })
export class UsuarioRol {
  /**
   * Cédula del usuario
   */
  @ApiProperty({ description: 'Cédula del usuario' })
  @PrimaryColumn('varchar', { name: 'URO_USU_CEDULA', length: 20 })
  usuarioCedula: string;

  /**
   * Rol asignado al usuario
   */
  @ApiProperty({ 
    description: 'Rol asignado al usuario',
    enum: RolUsuario,
    enumName: 'RolUsuario'
  })
  @PrimaryColumn({
    name: 'URO_ROL',
    type: 'enum',
    enum: RolUsuario
  })
  rol: RolUsuario;

  /**
   * Fecha de asignación del rol
   */
  @ApiProperty({ 
    description: 'Fecha en que se asignó el rol al usuario',
    example: '2024-03-15T10:30:00Z'
  })
  @CreateDateColumn({ 
    name: 'URO_CREATED_AT',
    type: 'timestamp'
  })
  createdAt: Date;

  /**
   * Relación con el usuario
   */
  @ManyToOne(() => Usuario, usuario => usuario.usuarioRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'URO_USU_CEDULA', referencedColumnName: 'cedula' })
  usuario: Usuario;
} 