import { Controller, Post, Delete, Get, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiProperty } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolUsuario } from './usuario.entity';
import { UsuarioRolService } from './usuario-rol.service';
import { PermissionUtils } from '../auth/utils/permission.utils';

/**
 * DTO para asignar rol a usuario
 */
export class AsignarRolDto {
  @ApiProperty({ description: 'Cédula del usuario' })
  usuarioCedula: string;

  @ApiProperty({
    description: 'Rol a asignar',
    enum: Object.values(RolUsuario),
    example: RolUsuario.SUPERVISOR,
  })
  rol: RolUsuario;
}

/**
 * DTO para establecer múltiples roles
 */
export class EstablecerRolesDto {
  @ApiProperty({ description: 'Cédula del usuario' })
  usuarioCedula: string;

  @ApiProperty({
    description: 'Roles a establecer',
    enum: Object.values(RolUsuario),
    isArray: true,
    example: [RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR],
  })
  roles: RolUsuario[];
}

/**
 * Controlador para gestión de roles múltiples de usuarios
 */
@ApiTags('Usuario Roles')
@ApiBearerAuth('access-token')
@Controller('usuarios/roles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsuarioRolController {
  constructor(private readonly usuarioRolService: UsuarioRolService) {}

  /**
   * Asigna un rol a un usuario
   */
  @Post('asignar')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Asignar un rol a un usuario' })
  @ApiResponse({ 
    status: 201, 
    description: 'Rol asignado exitosamente' 
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado' })
  @ApiResponse({ status: 409, description: 'El usuario ya tiene ese rol' })
  async asignarRol(@Body() asignarRolDto: AsignarRolDto, @Request() req) {
    // Verificar permisos
    PermissionUtils.verificarPermisoCreacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.usuarioRolService.asignarRol(
      asignarRolDto.usuarioCedula,
      asignarRolDto.rol
    );
  }

  /**
   * Remueve un rol de un usuario
   */
  @Delete(':usuarioCedula/:rol')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Remover un rol de un usuario' })
  @ApiParam({ name: 'usuarioCedula', description: 'Cédula del usuario' })
  @ApiParam({
    name: 'rol',
    description: 'Rol a remover',
    schema: {
      type: 'string',
      enum: Object.values(RolUsuario),
    },
  })
  @ApiResponse({ 
    status: 200, 
    description: 'Rol removido exitosamente' 
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  @ApiResponse({ status: 404, description: 'Usuario no tiene ese rol' })
  async removerRol(
    @Param('usuarioCedula') usuarioCedula: string,
    @Param('rol') rol: string,
    @Request() req
  ) {
    // Verificar permisos
    PermissionUtils.verificarPermisoEliminacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.usuarioRolService.removerRol(usuarioCedula, rol as RolUsuario);
  }

  /**
   * Obtiene todos los roles de un usuario
   */
  @Get(':usuarioCedula')
  @Roles(RolUsuario.ADMIN, RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  @ApiOperation({ summary: 'Obtener roles de un usuario' })
  @ApiParam({ name: 'usuarioCedula', description: 'Cédula del usuario' })
  @ApiResponse({ 
    status: 200, 
    description: 'Roles del usuario obtenidos exitosamente',
    schema: {
      type: 'array',
      items: {
        type: 'string',
        enum: Object.values(RolUsuario)
      },
      example: ['SUPERVISOR', 'SUPLENTE_SUPERVISOR']
    }
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido' })
  async obtenerRolesUsuario(
    @Param('usuarioCedula') usuarioCedula: string,
    @Request() req
  ) {
    // Verificar permisos
    PermissionUtils.verificarPermisoVisualizacion(PermissionUtils.resolveEffectiveRoles(req.user));

    // Los usuarios no administradores solo pueden ver sus propios roles
    const userRoles = PermissionUtils.resolveEffectiveRoles(req.user);
    if (!userRoles.includes(RolUsuario.ADMIN) && req.user.cedula !== usuarioCedula) {
      throw new Error('Solo puedes consultar tus propios roles');
    }

    return await this.usuarioRolService.obtenerRolesUsuario(usuarioCedula);
  }

  /**
   * Establece todos los roles de un usuario (reemplaza los existentes)
   */
  @Post('establecer')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Establecer roles de un usuario (reemplaza existentes)' })
  @ApiResponse({ 
    status: 201, 
    description: 'Roles establecidos exitosamente' 
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado' })
  async establecerRoles(@Body() establecerRolesDto: EstablecerRolesDto, @Request() req) {
    // Verificar permisos
    PermissionUtils.verificarPermisoCreacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.usuarioRolService.establecerRoles(
      establecerRolesDto.usuarioCedula,
      establecerRolesDto.roles
    );
  }

  /**
   * Obtiene todos los usuarios con un rol específico
   */
  @Get('por-rol/:rol')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Obtener usuarios por rol específico' })
  @ApiParam({
    name: 'rol',
    description: 'Rol a consultar',
    schema: {
      type: 'string',
      enum: Object.values(RolUsuario),
    },
  })
  @ApiResponse({ 
    status: 200, 
    description: 'Usuarios con el rol obtenidos exitosamente',
    schema: {
      type: 'array',
      items: {
        type: 'string'
      },
      example: ['123456789', '987654321']
    }
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  async obtenerUsuariosPorRol(@Param('rol') rol: string, @Request() req) {
    // Verificar permisos
    PermissionUtils.verificarPermisoVisualizacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.usuarioRolService.obtenerUsuariosPorRol(rol as RolUsuario);
  }
} 