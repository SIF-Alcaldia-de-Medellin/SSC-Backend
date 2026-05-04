import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { jwtConstants, STRATEGY_TYPES } from '../constants';
import { UsuarioRol } from '../../usuarios/usuario-rol.entity';
import { PermissionUtils } from '../utils/permission.utils';

/**
 * Estrategia de autenticación JWT
 * 
 * Valida tokens JWT para proteger rutas y obtiene los roles actuales del usuario
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, STRATEGY_TYPES.JWT) {
  constructor(
    @InjectRepository(UsuarioRol)
    private readonly usuarioRolRepository: Repository<UsuarioRol>
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtConstants.secret,
    });
  }

  /**
   * Valida el payload del token JWT y obtiene los roles actuales del usuario
   * 
   * @param payload - Contenido del token JWT
   * @returns Los datos del usuario autenticado con sus roles actuales
   */
  async validate(payload: any) {
    // Obtener los roles actuales del usuario desde la base de datos
    const rolesFromDb = await PermissionUtils.obtenerRolesUsuario(
      payload.sub,
      this.usuarioRolRepository
    );

    const roles = PermissionUtils.resolveEffectiveRoles({
      roles: rolesFromDb,
      rol: payload.rol,
    });

    return { 
      cedula: payload.sub, 
      email: payload.email,
      rol: payload.rol, // Mantener para compatibilidad
      roles, // Roles múltiples; si la tabla auxiliar está vacía, coincide con el JWT
    };
  }
} 