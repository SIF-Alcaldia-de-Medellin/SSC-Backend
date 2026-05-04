import { Controller, Post, Delete, Get, Body, Param, UseGuards, Request, ParseIntPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolUsuario } from '../usuarios/usuario.entity';
import { ContratoSuplenteService, CreateContratoSuplenteDto } from './contrato-suplente.service';
import { PermissionUtils } from '../auth/utils/permission.utils';

/**
 * Controlador para gestión de asignaciones de suplentes a contratos
 */
@ApiTags('Contrato Suplentes')
@ApiBearerAuth('access-token')
@Controller('contratos/suplentes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ContratoSuplenteController {
  constructor(private readonly contratoSuplenteService: ContratoSuplenteService) {}

  /**
   * Asigna un suplente a un contrato
   */
  @Post()
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Asignar un suplente a un contrato' })
  @ApiResponse({ 
    status: 201, 
    description: 'Suplente asignado exitosamente' 
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos - Usuario no tiene rol de suplente' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  @ApiResponse({ status: 404, description: 'Contrato o usuario no encontrado' })
  @ApiResponse({ status: 409, description: 'El usuario ya está asignado como suplente a este contrato' })
  async asignarSuplente(@Body() createDto: CreateContratoSuplenteDto, @Request() req) {
    // Verificar permisos
    PermissionUtils.verificarPermisoCreacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.contratoSuplenteService.asignarSuplente(createDto);
  }

  /**
   * Remueve un suplente de un contrato
   */
  @Delete(':contratoId/:usuarioCedula')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Remover un suplente de un contrato' })
  @ApiParam({ name: 'contratoId', description: 'ID del contrato' })
  @ApiParam({ name: 'usuarioCedula', description: 'Cédula del suplente' })
  @ApiResponse({ 
    status: 200, 
    description: 'Suplente removido exitosamente' 
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido - Solo administradores' })
  @ApiResponse({ status: 404, description: 'Asignación de suplente no encontrada' })
  async removerSuplente(
    @Param('contratoId', ParseIntPipe) contratoId: number,
    @Param('usuarioCedula') usuarioCedula: string,
    @Request() req
  ) {
    // Verificar permisos
    PermissionUtils.verificarPermisoEliminacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.contratoSuplenteService.removerSuplente(contratoId, usuarioCedula);
  }

  /**
   * Obtiene todos los suplentes de un contrato
   */
  @Get('contrato/:contratoId')
  @Roles(RolUsuario.ADMIN, RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  @ApiOperation({ summary: 'Obtener suplentes de un contrato' })
  @ApiParam({ name: 'contratoId', description: 'ID del contrato' })
  @ApiResponse({ 
    status: 200, 
    description: 'Suplentes del contrato obtenidos exitosamente' 
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido' })
  async obtenerSuplentesPorContrato(
    @Param('contratoId', ParseIntPipe) contratoId: number,
    @Request() req
  ) {
    // Verificar permisos
    PermissionUtils.verificarPermisoVisualizacion(PermissionUtils.resolveEffectiveRoles(req.user));

    return await this.contratoSuplenteService.obtenerSuplentesPorContrato(contratoId);
  }

  /**
   * Obtiene todos los contratos donde un usuario es suplente
   */
  @Get('usuario/:usuarioCedula')
  @Roles(RolUsuario.ADMIN, RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  @ApiOperation({ summary: 'Obtener contratos donde un usuario es suplente' })
  @ApiParam({ name: 'usuarioCedula', description: 'Cédula del usuario' })
  @ApiResponse({ 
    status: 200, 
    description: 'Contratos donde el usuario es suplente obtenidos exitosamente' 
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido' })
  async obtenerContratosPorSuplente(
    @Param('usuarioCedula') usuarioCedula: string,
    @Request() req
  ) {
    // Verificar permisos
    PermissionUtils.verificarPermisoVisualizacion(PermissionUtils.resolveEffectiveRoles(req.user));

    // Los usuarios no administradores solo pueden ver sus propias asignaciones como suplente
    const userRoles = PermissionUtils.resolveEffectiveRoles(req.user);
    if (!userRoles.includes(RolUsuario.ADMIN) && req.user.cedula !== usuarioCedula) {
      throw new Error('Solo puedes consultar tus propias asignaciones como suplente');
    }

    return await this.contratoSuplenteService.obtenerContratosPorSuplente(usuarioCedula);
  }

  /**
   * Obtiene todos los contratos del usuario (como supervisor y como suplente)
   */
  @Get('mis-contratos')
  @Roles(RolUsuario.SUPERVISOR, RolUsuario.SUPLENTE_SUPERVISOR)
  @ApiOperation({ summary: 'Obtener todos los contratos del usuario autenticado (supervisor + suplente)' })
  @ApiResponse({ 
    status: 200, 
    description: 'Contratos del usuario obtenidos exitosamente',
    schema: {
      type: 'object',
      properties: {
        comeoSupervisor: {
          type: 'array',
          description: 'Contratos donde es supervisor'
        },
        comoSuplente: {
          type: 'array', 
          description: 'Contratos donde es suplente'
        }
      }
    }
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Acceso prohibido' })
  async obtenerMisContratos(@Request() req) {
    // Verificar permisos
    PermissionUtils.verificarPermisoVisualizacion(PermissionUtils.resolveEffectiveRoles(req.user));

    const usuarioCedula = req.user.cedula;
    const userRoles = PermissionUtils.resolveEffectiveRoles(req.user);

    const resultado: {
      comoSupervisor: any[];
      comoSuplente: any[];
    } = {
      comoSupervisor: [],
      comoSuplente: []
    };

    // Si tiene rol de supervisor, obtener contratos como supervisor
    if (userRoles.includes(RolUsuario.SUPERVISOR)) {
      // Aquí iría la lógica para obtener contratos como supervisor
      // Por ahora dejamos vacío, pero se podría integrar con ContratosService
    }

    // Si tiene rol de suplente supervisor, obtener contratos como suplente
    if (userRoles.includes(RolUsuario.SUPLENTE_SUPERVISOR)) {
      resultado.comoSuplente = await this.contratoSuplenteService.obtenerContratosPorSuplente(usuarioCedula);
    }

    return resultado;
  }
} 