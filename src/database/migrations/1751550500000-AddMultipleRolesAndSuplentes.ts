import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMultipleRolesAndSuplentes1751550500000 implements MigrationInterface {
    name = 'AddMultipleRolesAndSuplentes1751550500000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        console.log('🔧 Iniciando migración de múltiples roles...');
        
        // Verificar el esquema actual y establecer el correcto
        const initialSchema = await queryRunner.query(`SELECT current_schema() as schema`);
        const isTestSchema = initialSchema[0]?.schema === 'SSC_TEST';
        
        // Establecer el esquema correcto según el contexto
        const targetSchema = isTestSchema ? 'SSC_TEST' : 'SSC';
        await queryRunner.query(`SET search_path TO "${targetSchema}"`);
        
        console.log(`Ejecutando migración de múltiples roles en esquema: ${targetSchema}`);
        
        // Verificar si el valor SUPLENTE_SUPERVISOR ya existe en el enum
        try {
            const enumValues = await queryRunner.query(`
                SELECT enumlabel 
                FROM pg_enum 
                WHERE enumtypid = (
                    SELECT oid 
                    FROM pg_type 
                    WHERE typname = 'USUARIO_ROL' 
                    AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
                )
            `);
            
            const hasSuplenteRole = enumValues.some(row => row.enumlabel === 'SUPLENTE_SUPERVISOR');
            
            if (!hasSuplenteRole) {
                console.log('➕ Agregando SUPLENTE_SUPERVISOR al enum USUARIO_ROL...');
                await queryRunner.query(`ALTER TYPE "USUARIO_ROL" ADD VALUE 'SUPLENTE_SUPERVISOR'`);
            } else {
                console.log('✅ SUPLENTE_SUPERVISOR ya existe en el enum');
            }
        } catch (error) {
            console.log('⚠️ Error verificando/actualizando enum USUARIO_ROL:', error.message);
            // Intentar crear el tipo si no existe
            try {
                await queryRunner.query(`
                    DO $$ 
                    BEGIN
                        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'USUARIO_ROL' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())) THEN
                            CREATE TYPE "USUARIO_ROL" AS ENUM ('ADMIN', 'SUPERVISOR', 'SUPLENTE_SUPERVISOR');
                        END IF;
                    END $$;
                `);
            } catch (createError) {
                console.log('❌ Error creando tipo USUARIO_ROL:', createError.message);
            }
        }

        // Crear tabla TBL_USUARIO_ROLES para asignación múltiple de roles
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_USUARIO_ROLES" (
                "URO_USU_CEDULA" VARCHAR(20) NOT NULL,
                "URO_ROL" "USUARIO_ROL" NOT NULL,
                "URO_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "PK_USUARIO_ROLES" PRIMARY KEY ("URO_USU_CEDULA", "URO_ROL")
            )
        `);

        // Agregar foreign key para TBL_USUARIO_ROLES solo si no existe
        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_USUARIO_ROLES_CEDULA'
                        AND table_name = 'TBL_USUARIO_ROLES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_USUARIO_ROLES" 
                        ADD CONSTRAINT "FK_USUARIO_ROLES_CEDULA" 
                        FOREIGN KEY ("URO_USU_CEDULA") 
                        REFERENCES "TBL_USUARIOS"("USU_CEDULA") 
                        ON DELETE CASCADE;
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('⚠️ Error agregando FK de TBL_USUARIO_ROLES:', error.message);
        }

        // Crear índices para TBL_USUARIO_ROLES
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_usuario_roles_cedula" 
            ON "TBL_USUARIO_ROLES" ("URO_USU_CEDULA")
        `);
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_usuario_roles_rol" 
            ON "TBL_USUARIO_ROLES" ("URO_ROL")
        `);

        // Crear tabla TBL_CONTRATO_SUPLENTES para asignar suplentes a contratos
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_CONTRATO_SUPLENTES" (
                "COS_CON_ID" INTEGER NOT NULL,
                "COS_USU_CEDULA" VARCHAR(20) NOT NULL,
                "COS_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "COS_ACTIVO" BOOLEAN DEFAULT TRUE,
                "COS_OBSERVACIONES" TEXT,
                CONSTRAINT "PK_CONTRATO_SUPLENTES" PRIMARY KEY ("COS_CON_ID", "COS_USU_CEDULA")
            )
        `);

        // Agregar foreign keys para TBL_CONTRATO_SUPLENTES solo si no existen
        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_CONTRATO_SUPLENTES_CONTRATO'
                        AND table_name = 'TBL_CONTRATO_SUPLENTES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_CONTRATO_SUPLENTES" 
                        ADD CONSTRAINT "FK_CONTRATO_SUPLENTES_CONTRATO" 
                        FOREIGN KEY ("COS_CON_ID") 
                        REFERENCES "TBL_CONTRATOS"("CON_ID") 
                        ON DELETE CASCADE;
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('⚠️ Error agregando FK_CONTRATO_SUPLENTES_CONTRATO:', error.message);
        }

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_CONTRATO_SUPLENTES_USUARIO'
                        AND table_name = 'TBL_CONTRATO_SUPLENTES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_CONTRATO_SUPLENTES" 
                        ADD CONSTRAINT "FK_CONTRATO_SUPLENTES_USUARIO" 
                        FOREIGN KEY ("COS_USU_CEDULA") 
                        REFERENCES "TBL_USUARIOS"("USU_CEDULA") 
                        ON DELETE CASCADE;
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('⚠️ Error agregando FK_CONTRATO_SUPLENTES_USUARIO:', error.message);
        }

        // Crear índices para TBL_CONTRATO_SUPLENTES
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_contrato_suplentes_contrato" 
            ON "TBL_CONTRATO_SUPLENTES" ("COS_CON_ID")
        `);
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_contrato_suplentes_usuario" 
            ON "TBL_CONTRATO_SUPLENTES" ("COS_USU_CEDULA")
        `);
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_contrato_suplentes_activo" 
            ON "TBL_CONTRATO_SUPLENTES" ("COS_ACTIVO")
        `);

        // Migrar roles existentes a la nueva tabla (solo si hay datos en TBL_USUARIOS)
        try {
            const userCount = await queryRunner.query(`
                SELECT COUNT(*) as count FROM "TBL_USUARIOS"
            `);
            
            if (parseInt(userCount[0].count) > 0) {
                console.log('📦 Migrando roles existentes a TBL_USUARIO_ROLES...');
                await queryRunner.query(`
                    INSERT INTO "TBL_USUARIO_ROLES" ("URO_USU_CEDULA", "URO_ROL", "URO_CREATED_AT")
                    SELECT 
                        "USU_CEDULA", 
                        "USU_ROL",
                        "USU_CREATED_AT"
                    FROM "TBL_USUARIOS"
                    WHERE "USU_ROL" IS NOT NULL
                    ON CONFLICT DO NOTHING
                `);
                console.log('✅ Roles migrados exitosamente');
            } else {
                console.log('ℹ️ No hay usuarios existentes para migrar');
            }
        } catch (error) {
            console.log('⚠️ Error migrando roles existentes:', error.message);
        }

        // Agregar comentarios de documentación
        try {
            await queryRunner.query(`
                COMMENT ON TABLE "TBL_USUARIO_ROLES" 
                IS 'Permite asignación múltiple de roles por usuario. Un usuario puede tener varios roles simultáneamente.'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_USUARIO_ROLES"."URO_USU_CEDULA" 
                IS 'Cédula del usuario (FK hacia TBL_USUARIOS)'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_USUARIO_ROLES"."URO_ROL" 
                IS 'Rol asignado al usuario (ADMIN, SUPERVISOR, SUPLENTE_SUPERVISOR)'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_USUARIO_ROLES"."URO_CREATED_AT" 
                IS 'Fecha de asignación del rol al usuario'
            `);

            await queryRunner.query(`
                COMMENT ON TABLE "TBL_CONTRATO_SUPLENTES" 
                IS 'Asigna usuarios con rol SUPLENTE_SUPERVISOR a contratos específicos'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_CONTRATO_SUPLENTES"."COS_CON_ID" 
                IS 'ID del contrato (FK hacia TBL_CONTRATOS)'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_CONTRATO_SUPLENTES"."COS_USU_CEDULA" 
                IS 'Cédula del usuario suplente (FK hacia TBL_USUARIOS)'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_CONTRATO_SUPLENTES"."COS_CREATED_AT" 
                IS 'Fecha de asignación del suplente al contrato'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_CONTRATO_SUPLENTES"."COS_ACTIVO" 
                IS 'Indica si la asignación del suplente está activa'
            `);
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_CONTRATO_SUPLENTES"."COS_OBSERVACIONES" 
                IS 'Observaciones sobre la asignación del suplente'
            `);

            // Actualizar comentario del enum de usuarios
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_USUARIOS"."USU_ROL" 
                IS 'Roles disponibles: ADMIN (acceso total), SUPERVISOR (gestión de contratos asignados), SUPLENTE_SUPERVISOR (puede ser asignado como suplente)'
            `);
        } catch (error) {
            console.log('⚠️ Error agregando comentarios:', error.message);
        }

        console.log('✅ Migración de múltiples roles completada');
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        console.log('⚠️ Ejecutando rollback de múltiples roles...');
        
        // Verificar el esquema actual y establecer el correcto
        const initialSchema = await queryRunner.query(`SELECT current_schema() as schema`);
        const isTestSchema = initialSchema[0]?.schema === 'SSC_TEST';
        
        // Establecer el esquema correcto según el contexto
        const targetSchema = isTestSchema ? 'SSC_TEST' : 'SSC';
        await queryRunner.query(`SET search_path TO "${targetSchema}"`);
        
        if (!isTestSchema) {
            console.log('🛡️ No ejecutando rollback en esquema de producción');
            return;
        }

        // Eliminar comentarios
        try {
            await queryRunner.query(`COMMENT ON TABLE "TBL_CONTRATO_SUPLENTES" IS NULL`);
            await queryRunner.query(`COMMENT ON TABLE "TBL_USUARIO_ROLES" IS NULL`);
        } catch (error) {
            console.log('⚠️ Error eliminando comentarios:', error.message);
        }
        
        // Eliminar las nuevas tablas
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_CONTRATO_SUPLENTES"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_USUARIO_ROLES"`);
        
        // Revertir comentario del enum de usuarios
        try {
            await queryRunner.query(`
                COMMENT ON COLUMN "TBL_USUARIOS"."USU_ROL" 
                IS 'Roles disponibles: ADMIN (acceso total), SUPERVISOR (gestión de contratos asignados)'
            `);
        } catch (error) {
            console.log('⚠️ Error revirtiendo comentario de usuarios:', error.message);
        }
        
        // Nota: No eliminamos el valor SUPLENTE_SUPERVISOR del enum para evitar problemas
        // si hay datos que lo usan. En PostgreSQL no es trivial eliminar valores de enum.
        console.log('ℹ️ Valor SUPLENTE_SUPERVISOR mantenido en enum para evitar conflictos');
    }
} 