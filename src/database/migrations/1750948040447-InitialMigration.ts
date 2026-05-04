import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialMigration1750948040447 implements MigrationInterface {
    name = 'InitialMigration1750948040447'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Crear esquemas si no existen
        await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "SSC"`);
        await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "SSC_TEST"`);

        // Verificar el esquema actual y establecer el correcto
        const initialSchema = await queryRunner.query(`SELECT current_schema() as schema`);
        const isTestSchema = initialSchema[0]?.schema === 'SSC_TEST';
        
        // Establecer el esquema correcto según el contexto
        const targetSchema = isTestSchema ? 'SSC_TEST' : 'SSC';
        await queryRunner.query(`SET search_path TO "${targetSchema}"`);
        
        // Verificar que el esquema esté correctamente establecido
        const currentSchema = await queryRunner.query(`SELECT current_schema() as schema`);
        console.log(`Ejecutando migración en esquema: ${currentSchema[0]?.schema || 'unknown'}`);

        // Solo crear tipos ENUM si no existen
        try {
            await queryRunner.query(`
                DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'USUARIO_ROL' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())) THEN
                        CREATE TYPE "USUARIO_ROL" AS ENUM ('ADMIN', 'SUPERVISOR');
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Tipo USUARIO_ROL ya existe o error creándolo:', error.message);
        }

        try {
            await queryRunner.query(`
                DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CONTRATO_ESTADO' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())) THEN
                        CREATE TYPE "CONTRATO_ESTADO" AS ENUM ('activo', 'terminado', 'suspendido', 'liquidado');
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Tipo CONTRATO_ESTADO ya existe o error creándolo:', error.message);
        }

        try {
            await queryRunner.query(`
                DO $$ 
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MODIFICACION_TIPO' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())) THEN
                        CREATE TYPE "MODIFICACION_TIPO" AS ENUM ('SUSPENSION', 'PRORROGA');
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Tipo MODIFICACION_TIPO ya existe o error creándolo:', error.message);
        }

        // Crear tablas solo si no existen
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_USUARIOS" (
                "USU_CEDULA" VARCHAR(20) PRIMARY KEY,
                "USU_NOMBRE" VARCHAR(100) NOT NULL,
                "USU_EMAIL" VARCHAR(100) UNIQUE NOT NULL,
                "USU_PASSWORD" VARCHAR(100) NOT NULL,
                "USU_ROL" "USUARIO_ROL" NOT NULL DEFAULT 'SUPERVISOR',
                "USU_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_CONTRATOS" (
                "CON_ID" SERIAL PRIMARY KEY,
                "CON_USU_CEDULA" VARCHAR(20) NOT NULL,
                "CON_NRO_CONTRATO" VARCHAR(20) UNIQUE NOT NULL,
                "CON_ANO_SUSCRIPCION" SMALLINT NOT NULL,
                "CON_PROGRAMA" VARCHAR(255) NOT NULL,
                "CON_TIPO_CONTRATO" VARCHAR(100) NOT NULL,
                "CON_OBJETO" TEXT NOT NULL,
                "CON_IDENTIFICADOR_SIMPLE" VARCHAR(100) NOT NULL,
                "CON_SUPLENTES" VARCHAR(255),
                "CON_APOYO" VARCHAR(255),
                "CON_ESTADO" "CONTRATO_ESTADO" DEFAULT 'activo',
                "CON_CONTRATISTA" VARCHAR(255) NOT NULL,
                "CON_NRO_PROCESO" VARCHAR(100) NOT NULL,
                "CON_FECHA_INI" DATE NOT NULL,
                "CON_FECHA_TER_INI" DATE NOT NULL,
                "CON_FECHA_TER_ACT" DATE NOT NULL,
                "CON_VALOR_INI" BIGINT NOT NULL,
                "CON_VALOR_TOTAL" BIGINT NOT NULL
            )
        `);

        // Agregar foreign key solo si no existe
        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_CONTRATOS_USUARIO' 
                        AND table_name = 'TBL_CONTRATOS'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_CONTRATOS" 
                        ADD CONSTRAINT "FK_CONTRATOS_USUARIO" 
                        FOREIGN KEY ("CON_USU_CEDULA") 
                        REFERENCES "TBL_USUARIOS"("USU_CEDULA");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_CONTRATOS ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_CUO" (
                "CUO_ID" SERIAL PRIMARY KEY,
                "CUO_CON_ID" INTEGER NOT NULL,
                "CUO_NRO" VARCHAR(20) NOT NULL,
                "CUO_LATITUD" DECIMAL(10,8) NOT NULL,
                "CUO_LONGITUD" DECIMAL(11,8) NOT NULL,
                "CUO_COMUNA" VARCHAR(50) NOT NULL,
                "CUO_BARRIO" VARCHAR(100) NOT NULL,
                "CUO_DESCRIPCION" TEXT NOT NULL
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_CUO_CONTRATO'
                        AND table_name = 'TBL_CUO'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_CUO" 
                        ADD CONSTRAINT "FK_CUO_CONTRATO" 
                        FOREIGN KEY ("CUO_CON_ID") 
                        REFERENCES "TBL_CONTRATOS"("CON_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_CUO ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_ACTIVIDADES" (
                "ACT_ID" SERIAL PRIMARY KEY,
                "ACT_CUO_ID" INTEGER NOT NULL,
                "ACT_ACTIVIDAD" VARCHAR NOT NULL,
                "ACT_METAFISICA" FLOAT NOT NULL,
                "ACT_PROYECTADO_FINANCIERO" BIGINT NOT NULL,
                "ACT_UNIDADES_AVANCE" VARCHAR NOT NULL
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_ACTIVIDADES_CUO'
                        AND table_name = 'TBL_ACTIVIDADES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_ACTIVIDADES" 
                        ADD CONSTRAINT "FK_ACTIVIDADES_CUO" 
                        FOREIGN KEY ("ACT_CUO_ID") 
                        REFERENCES "TBL_CUO"("CUO_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_ACTIVIDADES ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_SEGUIMIENTOGENERAL" (
                "SEG_ID" SERIAL PRIMARY KEY,
                "SEG_CON_ID" INTEGER NOT NULL,
                "SEG_AVANCE_FINANCIERO" DECIMAL(15,2) NOT NULL,
                "SEG_AVANCE_FISICO" DECIMAL(5,2) NOT NULL,
                "SEG_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "SEG_OBSERVACIONES" TEXT
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_SEGUIMIENTO_CONTRATO'
                        AND table_name = 'TBL_SEGUIMIENTOGENERAL'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_SEGUIMIENTOGENERAL" 
                        ADD CONSTRAINT "FK_SEGUIMIENTO_CONTRATO" 
                        FOREIGN KEY ("SEG_CON_ID") 
                        REFERENCES "TBL_CONTRATOS"("CON_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_SEGUIMIENTOGENERAL ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_SEGUIMIENTOACTIVIDAD" (
                "SEG_ID" SERIAL PRIMARY KEY,
                "SEG_ACT_ID" INTEGER NOT NULL,
                "SEG_AVANCE_FISICO" DECIMAL(5,2) NOT NULL,
                "SEG_COSTO_APROXIMADO" DECIMAL(15,2) NOT NULL,
                "SEG_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "SEG_DESCRIPCION_SEGUIMIENTO" TEXT NOT NULL,
                "SEG_PROYECCION_ACTIVIDADES" TEXT NOT NULL
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_SEGUIMIENTO_ACTIVIDAD'
                        AND table_name = 'TBL_SEGUIMIENTOACTIVIDAD'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_SEGUIMIENTOACTIVIDAD" 
                        ADD CONSTRAINT "FK_SEGUIMIENTO_ACTIVIDAD" 
                        FOREIGN KEY ("SEG_ACT_ID") 
                        REFERENCES "TBL_ACTIVIDADES"("ACT_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_SEGUIMIENTOACTIVIDAD ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_MODIFICACIONES" (
                "MOD_ID" SERIAL PRIMARY KEY,
                "MOD_CON_ID" INTEGER NOT NULL,
                "MOD_TIPO" "MODIFICACION_TIPO" NOT NULL,
                "MOD_FECHA_INICIAL" DATE NOT NULL,
                "MOD_FECHA_FINAL" DATE NOT NULL,
                "MOD_DURACION" INTEGER NOT NULL,
                "MOD_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "MOD_OBSERVACIONES" TEXT
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_MODIFICACIONES_CONTRATO'
                        AND table_name = 'TBL_MODIFICACIONES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_MODIFICACIONES" 
                        ADD CONSTRAINT "FK_MODIFICACIONES_CONTRATO" 
                        FOREIGN KEY ("MOD_CON_ID") 
                        REFERENCES "TBL_CONTRATOS"("CON_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_MODIFICACIONES ya existe:', error.message);
        }

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "TBL_ADICIONES" (
                "ADI_ID" SERIAL PRIMARY KEY,
                "ADI_CON_ID" INTEGER NOT NULL,
                "ADI_VALOR_ADICION" BIGINT NOT NULL,
                "ADI_FECHA" DATE NOT NULL,
                "ADI_CREATED_AT" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                "ADI_OBSERVACIONES" TEXT
            )
        `);

        try {
            await queryRunner.query(`
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.table_constraints 
                        WHERE constraint_name = 'FK_ADICIONES_CONTRATO'
                        AND table_name = 'TBL_ADICIONES'
                        AND table_schema = current_schema()
                    ) THEN
                        ALTER TABLE "TBL_ADICIONES" 
                        ADD CONSTRAINT "FK_ADICIONES_CONTRATO" 
                        FOREIGN KEY ("ADI_CON_ID") 
                        REFERENCES "TBL_CONTRATOS"("CON_ID");
                    END IF;
                END $$;
            `);
        } catch (error) {
            console.log('Foreign key TBL_ADICIONES ya existe:', error.message);
        }

        // Crear índices solo si no existen
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_contratos_supervisor" ON "TBL_CONTRATOS"("CON_USU_CEDULA")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_cuo_contrato" ON "TBL_CUO"("CUO_CON_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_actividades_cuo" ON "TBL_ACTIVIDADES"("ACT_CUO_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_seguimiento_contrato" ON "TBL_SEGUIMIENTOGENERAL"("SEG_CON_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_seguimiento_actividad" ON "TBL_SEGUIMIENTOACTIVIDAD"("SEG_ACT_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_modificaciones_contrato" ON "TBL_MODIFICACIONES"("MOD_CON_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_adiciones_contrato" ON "TBL_ADICIONES"("ADI_CON_ID")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_usuarios_rol" ON "TBL_USUARIOS"("USU_ROL")`);

        // Crear vista solo si no existe
        try {
            await queryRunner.query(`
                CREATE OR REPLACE VIEW "VW_USUARIOS_ROLES" AS
                SELECT 
                    "USU_CEDULA" as cedula,
                    "USU_NOMBRE" as nombre,
                    "USU_EMAIL" as email,
                    "USU_ROL" as rol,
                    "USU_CREATED_AT" as fecha_creacion
                FROM "TBL_USUARIOS"
                ORDER BY "USU_ROL", "USU_NOMBRE"
            `);
        } catch (error) {
            console.log('Error creando vista:', error.message);
        }

        // Agregar comentarios solo si estamos en esquema de pruebas
        if (isTestSchema) {
            try {
                await queryRunner.query(`COMMENT ON TABLE "TBL_USUARIOS" IS 'Almacena la información de los usuarios del sistema'`);
                await queryRunner.query(`COMMENT ON COLUMN "TBL_USUARIOS"."USU_ROL" IS 'Roles disponibles: ADMIN (acceso total), SUPERVISOR (gestión de contratos asignados)'`);
            } catch (error) {
                console.log('Error agregando comentarios:', error.message);
            }
        }

        console.log('✅ Migración inicial completada');
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        console.log('⚠️ Ejecutando rollback de migración inicial...');
        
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

        // Eliminar vista
        await queryRunner.query(`DROP VIEW IF EXISTS "VW_USUARIOS_ROLES"`);
        
        // Eliminar índices
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_usuarios_rol"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_adiciones_contrato"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_modificaciones_contrato"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_seguimiento_actividad"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_seguimiento_contrato"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_actividades_cuo"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_cuo_contrato"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_contratos_supervisor"`);

        // Eliminar tablas en orden reverso de dependencias
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_ADICIONES"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_MODIFICACIONES"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_SEGUIMIENTOACTIVIDAD"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_ACTIVIDADES"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_SEGUIMIENTOGENERAL"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_CUO"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_CONTRATOS"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "TBL_USUARIOS"`);

        // Eliminar tipos ENUM
        await queryRunner.query(`DROP TYPE IF EXISTS "MODIFICACION_TIPO"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "CONTRATO_ESTADO"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "USUARIO_ROL"`);
    }
}
