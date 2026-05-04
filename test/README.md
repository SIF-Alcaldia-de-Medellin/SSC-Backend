# Configuración de Tests - Base de Datos de Producción con Esquema de Pruebas

Esta configuración permite ejecutar tests utilizando la misma base de datos de producción pero con un esquema separado (`SSC_TEST`) para mantener el aislamiento de datos.

## ✅ Ventajas de esta configuración

- **Aislamiento completo**: Los tests no afectan los datos de producción
- **Consistencia**: Misma base de datos, mismos drivers, mismas características
- **Simplicidad**: No necesitas mantener una base de datos separada
- **Realismo**: Tests ejecutados en el mismo entorno de base de datos

## 🔧 Configuración de Variables de Entorno

Crea un archivo `.env.test` en la raíz del proyecto con las credenciales de tu base de datos de producción:

```bash
# Base de datos (misma que producción)
DB_HOST=tu_host_de_produccion
DB_PORT=5432
DB_USERNAME=tu_usuario
DB_PASSWORD=tu_password
DB_DATABASE=ssc_database

# SSL si es necesario
DB_SSL=true

# Entorno de test
NODE_ENV=test
```

## 📦 Estructura de Tests

### Tests de Integración

```typescript
import { TestUtils, beforeEachTest, afterAllTests, seedTestData, TEST_USERS } from '../src/test/test.utils';
import { DataSource } from 'typeorm';

describe('Mi Test de Integración', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
  });

  beforeEach(async () => {
    await beforeEachTest(); // Limpia datos entre tests
    await seedTestData(dataSource); // Crea datos de prueba si es necesario
  });

  afterAll(async () => {
    await afterAllTests(); // Cleanup final
  });

  it('debería hacer algo', async () => {
    // Tu test aquí
    // Datos disponibles: TEST_USERS.admin, TEST_USERS.supervisor, etc.
  });
});
```

### Tests E2E con NestJS

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { TestUtils, afterAllTests } from '../src/test/test.utils';
import { AppModule } from '../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await TestUtils.setupTestDatabase();
    
    const moduleFixture = await TestUtils.createTestingModule([AppModule]);
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  beforeEach(async () => {
    await TestUtils.cleanupBetweenTests();
  });

  afterAll(async () => {
    await app.close();
    await afterAllTests();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200);
  });
});
```

## 🛠️ Funciones Disponibles

### TestUtils

- `TestUtils.setupTestDatabase()`: Inicializa el esquema de pruebas
- `TestUtils.cleanupBetweenTests()`: Limpia datos entre tests
- `TestUtils.teardownTestDatabase()`: Cierra conexión y limpia
- `TestUtils.getDataSource()`: Obtiene el DataSource para queries directas
- `TestUtils.createTestingModule(modules)`: Crea módulo de testing

### Datos de Prueba

- `TEST_USERS`: Usuarios predefinidos (admin, supervisor, suplente)
- `TEST_CONTRACTS`: Contratos predefinidos
- `seedTestData(dataSource)`: Crea datos de prueba básicos
- `createTestUser(dataSource, userData)`: Crea usuario específico
- `createTestContract(dataSource, contractData)`: Crea contrato específico

### Funciones Helper

- `beforeEachTest()`: Para usar en beforeEach
- `afterAllTests()`: Para usar en afterAll

## 🏗️ Esquema de Pruebas

- **Esquema de Producción**: `SSC`
- **Esquema de Pruebas**: `SSC_TEST`
- **Migraciones**: Se ejecutan automáticamente en el esquema de pruebas
- **Limpieza**: Datos se limpian automáticamente entre tests

## 🚀 Comandos de Test

```bash
# Tests unitarios
npm run test

# Tests de integración
npm run test:integration

# Tests e2e
npm run test:e2e

# Tests con coverage
npm run test:cov
```

## ⚠️ Consideraciones Importantes

1. **Credenciales**: Las credenciales en `.env.test` deben tener permisos para crear esquemas
2. **Esquema**: El esquema `SSC_TEST` se crea/destruye automáticamente
3. **Datos**: Los datos de prueba son temporales y se limpian entre tests
4. **Producción**: Los datos de producción NUNCA se ven afectados

## 🔍 Debugging

Para ver logs detallados de la configuración de base de datos:

```bash
NODE_ENV=test npm run test:integration
```

Los logs mostrarán:
- 🧪 Configuración del entorno de test
- 📍 Conexión a la base de datos
- 🏗️ Esquema de pruebas utilizado
- 🔧 Variables de entorno detectadas 