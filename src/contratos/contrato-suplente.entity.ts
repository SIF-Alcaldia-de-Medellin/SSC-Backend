import { Entity, Column, PrimaryColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Contrato } from './contrato.entity';
import { Usuario } from '../usuarios/usuario.entity';

/**
 * Entidad que representa la tabla TBL_CONTRATO_SUPLENTES
 * 
 * Permite asignar usuarios con rol SUPLENTE_SUPERVISOR a contratos específicos
 * Un contrato puede tener múltiples suplentes y un suplente puede estar asignado a múltiples contratos
 */
@Entity({ schema: 'SSC', name: 'TBL_CONTRATO_SUPLENTES' })
export class ContratoSuplente {
  /**
   * ID del contrato
   */
  @ApiProperty({ description: 'ID del contrato' })
  @PrimaryColumn({ name: 'COS_CON_ID' })
  contratoId: number;

  /**
   * Cédula del usuario suplente
   */
  @ApiProperty({ description: 'Cédula del usuario suplente' })
  @PrimaryColumn('varchar', { name: 'COS_USU_CEDULA', length: 20 })
  usuarioCedula: string;

  /**
   * Fecha de asignación del suplente al contrato
   */
  @ApiProperty({ 
    description: 'Fecha en que se asignó el suplente al contrato',
    example: '2024-03-15T10:30:00Z'
  })
  @CreateDateColumn({ 
    name: 'COS_CREATED_AT',
    type: 'timestamp'
  })
  createdAt: Date;

  /**
   * Indica si la asignación está activa
   */
  @ApiProperty({ 
    description: 'Indica si la asignación del suplente está activa',
    default: true
  })
  @Column({ 
    name: 'COS_ACTIVO', 
    type: 'boolean',
    default: true
  })
  activo: boolean;

  /**
   * Observaciones sobre la asignación del suplente
   */
  @ApiProperty({ 
    description: 'Observaciones sobre la asignación del suplente',
    required: false
  })
  @Column('text', { 
    name: 'COS_OBSERVACIONES', 
    nullable: true 
  })
  observaciones?: string;

  /**
   * Relación con el contrato
   */
  @ManyToOne(() => Contrato, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'COS_CON_ID', referencedColumnName: 'id' })
  contrato: Contrato;

  /**
   * Relación con el usuario suplente
   */
  @ManyToOne(() => Usuario, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'COS_USU_CEDULA', referencedColumnName: 'cedula' })
  suplente: Usuario;
} 