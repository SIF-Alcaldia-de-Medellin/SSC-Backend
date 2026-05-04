import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPasswordControlFields1751550400000 implements MigrationInterface {
    name = 'AddPasswordControlFields1751550400000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Verificar el esquema actual y establecer el correcto
        const initialSchema = await queryRunner.query(`SELECT current_schema() as schema`);
        const isTestSchema = initialSchema[0]?.schema === 'SSC_TEST';
        
        // Establecer el esquema correcto según el contexto
        const targetSchema = isTestSchema ? 'SSC_TEST' : 'SSC';
        await queryRunner.query(`SET search_path TO "${targetSchema}"`);
        
        console.log(`Ejecutando migración de campos de contraseña en esquema: ${targetSchema}`);
        
        // Agregar campo para indicar si el usuario debe cambiar su contraseña
        await queryRunner.query(`
            ALTER TABLE "TBL_USUARIOS" 
            ADD COLUMN IF NOT EXISTS "USU_MUST_CHANGE_PASSWORD" boolean NOT NULL DEFAULT true
        `);

        // Agregar campo para almacenar la fecha del último cambio de contraseña
        await queryRunner.query(`
            ALTER TABLE "TBL_USUARIOS" 
            ADD COLUMN IF NOT EXISTS "USU_LAST_PASSWORD_CHANGE" timestamp NULL
        `);

        // Agregar comentarios descriptivos para documentar los campos
        await queryRunner.query(`
            COMMENT ON COLUMN "TBL_USUARIOS"."USU_MUST_CHANGE_PASSWORD" 
            IS 'Indica si el usuario debe cambiar su contraseña en el próximo login'
        `);

        await queryRunner.query(`
            COMMENT ON COLUMN "TBL_USUARIOS"."USU_LAST_PASSWORD_CHANGE" 
            IS 'Fecha y hora del último cambio de contraseña'
        `);

        // Crear índice para mejorar consultas por usuarios que deben cambiar contraseña
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_usuarios_must_change_password" 
            ON "TBL_USUARIOS" ("USU_MUST_CHANGE_PASSWORD")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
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
        
        // Eliminar índice
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_usuarios_must_change_password"`);
        
        // Eliminar comentarios
        await queryRunner.query(`
            COMMENT ON COLUMN "TBL_USUARIOS"."USU_LAST_PASSWORD_CHANGE" IS NULL
        `);
        
        await queryRunner.query(`
            COMMENT ON COLUMN "TBL_USUARIOS"."USU_MUST_CHANGE_PASSWORD" IS NULL
        `);
        
        // Eliminar campos
        await queryRunner.query(`
            ALTER TABLE "TBL_USUARIOS" 
            DROP COLUMN IF EXISTS "USU_LAST_PASSWORD_CHANGE"
        `);
        
        await queryRunner.query(`
            ALTER TABLE "TBL_USUARIOS" 
            DROP COLUMN IF EXISTS "USU_MUST_CHANGE_PASSWORD"
        `);
    }
} 