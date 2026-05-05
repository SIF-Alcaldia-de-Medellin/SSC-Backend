import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Usuario } from './usuario.entity';
import { UsuarioRol } from './usuario-rol.entity';
import { UsuariosService } from './usuarios.service';
import { UsuarioRolService } from './usuario-rol.service';
import { UsuariosController } from './usuarios.controller';
import { UsuarioRolController } from './usuario-rol.controller';

/**
 * Módulo de Usuarios
 * 
 * Gestiona los usuarios del sistema (TBL_USUARIOS) y sus roles múltiples.
 * Funcionalidades:
 * - CRUD de usuarios
 * - Gestión de roles múltiples por usuario
 * - Asignación y remoción de roles
 * - Actualización de perfiles
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Usuario, UsuarioRol])
  ],
  providers: [UsuariosService, UsuarioRolService],
  controllers: [UsuariosController, UsuarioRolController],
  exports: [UsuariosService, UsuarioRolService]
})
export class UsuariosModule {} 