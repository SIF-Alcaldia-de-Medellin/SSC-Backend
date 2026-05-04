import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContratosController } from './contratos.controller';
import { ContratoSuplenteController } from './contrato-suplente.controller';
import { ContratosService } from './contratos.service';
import { Contrato } from './contrato.entity';
import { ContratoSuplente } from './contrato-suplente.entity';
import { ContratoSuplenteService } from './contrato-suplente.service';
import { Usuario } from '../usuarios/usuario.entity';
import { UsuariosModule } from '../usuarios/usuarios.module';

/**
 * Módulo de Contratos
 * 
 * Gestiona los contratos de obra (TBL_CONTRATOS) y asignación de suplentes.
 * Funcionalidades:
 * - CRUD de contratos
 * - Gestión de información contractual
 * - Seguimiento de fechas y valores
 * - Relación con supervisores y suplentes
 * - Asignación de suplentes a contratos específicos
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Contrato, ContratoSuplente, Usuario]),
    UsuariosModule
  ],
  controllers: [ContratosController, ContratoSuplenteController],
  providers: [ContratosService, ContratoSuplenteService],
  exports: [ContratosService, ContratoSuplenteService]
})
export class ContratosModule {} 