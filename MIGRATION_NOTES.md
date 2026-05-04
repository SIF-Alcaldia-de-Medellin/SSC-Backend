# Migration Notes — Carga inicial Backend SSC

Documento de auditoría y decisiones de mapeo para la primera carga de datos
desde el archivo Excel `Migracion/New folder/Primera version BD_Contratos.xlsx`
hacia la base PostgreSQL del schema `SSC`.

> Fecha de auditoría: 2026-04-29
> Autor: Equipo de desarrollo SSC

---

## 1. Inventario del backend

### 1.1. Stack y conexión

- NestJS 11 + TypeORM 0.3 + PostgreSQL (Azure).
- Conexión a BD se inicializa en [`src/app.module.ts`](src/app.module.ts) y
  [`ormconfig.ts`](ormconfig.ts), ambos con `synchronize: false` y SSL.
- Variables de entorno relevantes: `DB_HOST`, `DB_PORT`, `DB_USERNAME`,
  `DB_PASSWORD`, `DB_DATABASE`, `DB_SCHEMA`.
- Migraciones existentes en `src/database/migrations/*` (3 migraciones, alineadas
  con el DDL del schema `SSC`).

### 1.2. Endpoints REST

| Módulo                   | Path base               | Operaciones |
|--------------------------|-------------------------|-------------|
| Auth                     | `/auth`                 | login, register, change-password |
| Usuarios                 | `/usuarios`             | CRUD básico (admin) |
| Usuario-Roles            | `/usuario-roles`        | gestión de roles múltiples |
| Contratos                | `/contratos`            | CRUD + búsqueda por supervisor / número |
| Contrato-Suplentes       | `/contrato-suplentes`   | asignación de suplentes |
| CUO                      | `/cuo`                  | CRUD + búsqueda por contrato |
| Actividades              | `/actividades`          | CRUD por CUO |
| Seguimiento General      | `/seguimiento-general`  | registro de avance financiero/físico |
| Seguimiento Actividad    | `/seguimiento-actividad`| seguimiento detallado |
| Modificaciones           | `/modificaciones`       | suspensiones y prórrogas |
| Adiciones                | `/adiciones`            | adiciones presupuestales |

Documentación interactiva en `/docs` (Swagger).

### 1.3. Lógica de negocio crítica que el script de carga debe respetar/saltar

| Servicio                       | Efecto colateral                                                                 | Decisión en el script |
|--------------------------------|----------------------------------------------------------------------------------|-----------------------|
| `ModificacionesService.create` | Calcula `MOD_DURACION` y suma esa duración a `CON_FECHA_TER_ACT` del contrato.    | **Saltar**: las fechas del contrato ya vienen en el Excel. Recalculamos `duracion = differenceInDays(fechaFinal, fechaInicio) + 1` por consistencia, pero no actualizamos el contrato. |
| `AdicionesService.create`      | Suma `ADI_VALOR_ADICION` a `CON_VALOR_TOTAL`.                                    | **Saltar**: `CON_VALOR_TOTAL` ya viene en el Excel. Validamos coherencia financiera al final (`valor_inicial + Σ adiciones ≈ valor_total`, tolerancia 1 COP). |
| `UsuariosService.create`       | Hashea contraseña con bcrypt (10 rounds) y duplica el rol en `TBL_USUARIO_ROLES`. | **Replicar**: el script hace bcrypt + inserta en ambas tablas. `USU_MUST_CHANGE_PASSWORD = true` para forzar el cambio en el primer login. |

---

## 2. Inventario del Excel fuente

Archivo: `Migracion/New folder/Primera version BD_Contratos.xlsx`

| Pestaña                    | Filas (datos) | Comentario |
|----------------------------|---------------|------------|
| `TBL_CONTRATOS`            | 240           | 19 columnas útiles, 35 columnas vacías (notas y colores). |
| `TBL_CUO`                  | 1.923         | Coordenadas con problemas de calidad. |
| `TBL_ACTIVIDADES`          | 34.616        | Columnas obligatorias en el DDL aparecen vacías en muchas filas. |
| `TBL_SEGUIMIENTOACTIVIDAD` | 22.354        | Mayoría sin avance/costo numérico. |
| `TBL_SEGUIMIENTOGENERAL`   | 1.301         | Avances con `"N.A"`. |
| `TBL_MODIFICACIONES`       | 108           | Tipos en español (`AMPLIACIÓN`/`SUSPENSIÓN`). |
| `TBL_ADICIONES`            | 46            | Fechas como `"SD"` (sin dato). |

Total aproximado: **60.588 filas** a procesar.

---

## 3. Decisiones de mapeo

### 3.1. Tabla `TBL_CONTRATOS`

| Campo destino             | Origen Excel            | Transformación |
|---------------------------|-------------------------|----------------|
| `CON_USU_CEDULA`          | `CON_SUPERVISOR_TECNICO`| Resolución vía `data/supervisores_map.csv` (mapeo manual nombre → cédula). |
| `CON_NRO_CONTRATO`        | `CON_NRO_CONTRATO`      | Convertir a `string` (Excel lo tiene como número). |
| `CON_ANO_SUSCRIPCION`     | `CON_ANO_SUSCRIPCION`   | `parseInt`. |
| `CON_PROGRAMA`            | `CON_PROGRAMA`          | Trim. |
| `CON_TIPO_CONTRATO`       | `CON_TIPO_CONTRATO`     | Trim, mantener original. Valores observados: `OBRA`, `INTERVENTORIA`, `INTER-ADMINISTRATIVO`, `CONVENIO`, `OBRA-DIRECTO`, `CONSULTORÍA`. |
| `CON_OBJETO`              | `CON_OBJETO`            | Trim. |
| `CON_IDENTIFICADOR_SIMPLE`| `CON_IDENTIFICADOR_SIMPLE` | Si vacío → default `IDF-{anoSuscripcion}-{nroContrato.slice(-4)}`. |
| `CON_SUPLENTES`           | `CON_SUPLENTES`         | `"NO TIENE"` → `NULL`; trim resto. |
| `CON_APOYO`               | `CON_APOYO`             | `"NO TIENE"` → `NULL`; trim resto. |
| `CON_ESTADO`              | `CON_ESTADO`            | Mapeo a ENUM (ver 3.1.1). |
| `CON_CONTRATISTA`         | `CON_CONTRATISTA`       | Trim. |
| `CON_NRO_PROCESO`         | `CON_NRO_PROCESO`       | Trim. |
| `CON_FECHA_INI`           | `CON_FECHA_INI`         | Truncar a `date` (descartar hora). |
| `CON_FECHA_TER_INI`       | `CON_FECHA_TER_INI`     | Truncar a `date`. |
| `CON_FECHA_TER_ACT`       | `CON_FECHA_TER_ACT`     | Truncar a `date` (Excel tiene horas como `19:12:00`). |
| `CON_VALOR_INI`           | `CON_VALOR_INI`         | `bigint`. |
| `CON_VALOR_TOTAL`         | `CON_VALOR_TOTAL`       | `bigint`. |

#### 3.1.1. Mapeo `CON_ESTADO`

Valores observados en el Excel (case-insensitive, normalizados sin acentos):

| Excel                          | DB ENUM        |
|--------------------------------|----------------|
| `LIQUIDADO`                    | `liquidado`    |
| `TERMINADO PENDIENTE LIQUIDAR` | `terminado`    |
| `TERMINADO`                    | `terminado`    |
| `EJECUCION` / `EJECUCIÓN`      | `activo`       |
| `ARCHIVO DEFINITIVO`           | `liquidado`    |
| `SUSPENDIDO`                   | `suspendido`   |
| `SIN INICIAR`                  | `activo`       |
| `PERDIDA DE COMPETENCIA`       | `terminado`    |
| `CESION`                       | `terminado`    |
| Cualquier otro                 | `activo` (default) + warning |

### 3.2. Tabla `TBL_USUARIOS` y `TBL_USUARIO_ROLES`

Origen: archivo manual `scripts/initial-load/data/supervisores_map.csv`.

Estructura del CSV:

```
nombre_excel,cedula,email,nombre_real,rol,suplente_de,observaciones
```

- `nombre_excel`: tal cual aparece en el Excel (en MAYÚSCULAS, con o sin
  acentos). Sirve de clave de unión.
- `cedula`: cédula real (string, 8-10 dígitos).
- `email`: correo institucional.
- `nombre_real`: nombre normalizado (con acentos correctos).
- `rol`: uno de `ADMIN | SUPERVISOR | SUPLENTE_SUPERVISOR`.
- `suplente_de`: cédula del supervisor titular (solo si `rol = SUPLENTE_SUPERVISOR`).
- `observaciones`: notas libres.

Reglas:

- Contraseña inicial: `Cambiar123*` (hasheada con bcrypt 10 rounds).
- `USU_MUST_CHANGE_PASSWORD = true`.
- `USU_LAST_PASSWORD_CHANGE = NULL`.
- Cada usuario se inserta en `TBL_USUARIOS` y se replica el rol primario en
  `TBL_USUARIO_ROLES`.

### 3.3. Tabla `TBL_CUO`

| Campo destino     | Origen Excel        | Transformación |
|-------------------|---------------------|----------------|
| `CUO_CON_ID`      | `CON_ID` (Excel)    | Resolver vía id-map de contratos. |
| `CUO_NRO`         | `CUO_NRO`           | Si vacío → `CUO-{con_id}-{seq}`. |
| `CUO_LATITUD`     | `CUO_LATITUD`       | Regex numérico (acepta `"6.201857,"` → `6.201857`); `"N.A"` o vacío → `0` con flag warning. |
| `CUO_LONGITUD`    | `CUO_LONGITUD`      | Igual que latitud. |
| `CUO_COMUNA`      | `CUO_COMUNA`        | Trim; `"N.A"` → `"SIN DATO"`. |
| `CUO_BARRIO`      | `CUO_BARRIO`        | Trim; vacío o `"N.A"` → `"SIN DATO"`. |
| `CUO_DESCRIPCION` | `CUO_DESCRIPCION`   | Trim. Si coordenadas inválidas, prefijar `"[COORDS_PENDIENTES] "`. |

### 3.4. Tabla `TBL_ACTIVIDADES`

| Campo destino             | Origen Excel              | Transformación |
|---------------------------|---------------------------|----------------|
| `ACT_CUO_ID`              | `CUO_ID` (Excel)          | Resolver vía id-map de CUOs. |
| `ACT_ACTIVIDAD`           | `ACTIVIDAD`               | Trim. |
| `ACT_METAFISICA`          | `ACT_METAFISICO` (sic)    | Parse a `float`; `null` → `0` con warning. |
| `ACT_PROYECTADO_FINANCIERO`| `ACT_PROYECTADO_FINANCIERO` | Parse a `bigint`; `null` → `0` con warning. |
| `ACT_UNIDADES_AVANCE`     | `ACT_UNIDADES_AVANCE`     | Trim; vacío → `"SIN UNIDAD"`. |

### 3.5. Tabla `TBL_MODIFICACIONES`

| Campo destino       | Origen Excel       | Transformación |
|---------------------|--------------------|----------------|
| `MOD_CON_ID`        | `CON_ID` (Excel)   | Resolver vía id-map de contratos. |
| `MOD_TIPO`          | `MOD_TIPO`         | `AMPLIACIÓN/AMPLIACION` → `PRORROGA`; `SUSPENSIÓN/SUSPENSION` → `SUSPENSION`. |
| `MOD_FECHA_INICIAL` | `FECHA INICIO`     | Truncar a `date`. |
| `MOD_FECHA_FINAL`   | `FECHA FINALIZA`   | Truncar a `date`. |
| `MOD_DURACION`      | `MOD_DURACION`     | Si vacío → `differenceInDays(final, inicio) + 1`. |
| `MOD_OBSERVACIONES` | (no existe)        | `NULL`. |

> Inserción directa: no actualizamos `CON_FECHA_TER_ACT` (ya viene en el Excel).

### 3.6. Tabla `TBL_ADICIONES`

| Campo destino       | Origen Excel        | Transformación |
|---------------------|---------------------|----------------|
| `ADI_CON_ID`        | `CON_ID` (Excel)    | Resolver vía id-map de contratos. |
| `ADI_VALOR_ADICION` | `ADI_VALOR_ADICION` | `bigint`. |
| `ADI_FECHA`         | `ADI_FECHA`         | `"SD"` o vacío → `CON_FECHA_INI` del contrato; sino truncar a `date`. |
| `ADI_OBSERVACIONES` | (no existe)         | `NULL`. |

> Inserción directa: no actualizamos `CON_VALOR_TOTAL`.

### 3.7. Tabla `TBL_SEGUIMIENTOGENERAL`

| Campo destino           | Origen Excel            | Transformación |
|-------------------------|-------------------------|----------------|
| `SEG_CON_ID`            | `CON_ID` (Excel)        | Resolver vía id-map de contratos. |
| `SEG_AVANCE_FINANCIERO` | `SEG_AVANCE_FINANCIERO` | `decimal(15,2)`. Si `null/N.A` → fila **rechazada**. |
| `SEG_AVANCE_FISICO`     | `SEG_AVANCE_FISICO`     | `decimal(5,2)`. Si `null/N.A` → fila **rechazada**. |
| `SEG_CREATED_AT`        | `SEG_FECHA`             | Sobrescribir el default `CURRENT_TIMESTAMP`. |
| `SEG_OBSERVACIONES`     | (no existe)             | `NULL`. |

### 3.8. Tabla `TBL_SEGUIMIENTOACTIVIDAD`

| Campo destino                | Origen Excel                       | Transformación |
|------------------------------|------------------------------------|----------------|
| `SEG_ACT_ID`                 | `ACT_ID` (Excel)                   | Resolver vía id-map de actividades. |
| `SEG_AVANCE_FISICO`          | `SEG_AVANCE_FISICO`                | `decimal(5,2)`. Si vacío → fila **rechazada**. |
| `SEG_COSTO_APROXIMADO`       | `SEG_COSTO_APROXIMADO`             | `decimal(15,2)`. Si vacío → fila **rechazada**. |
| `SEG_DESCRIPCION_SEGUIMIENTO`| `ACT_DESCRIPCION_SEGUIMIENTO`      | `text`. Si vacío → `"SIN DESCRIPCIÓN"`. |
| `SEG_PROYECCION_ACTIVIDADES` | `ACT_PROYECCION_ACTIVIDADES`       | `text`. Si vacío → `"SIN PROYECCIÓN"`. |
| `SEG_CREATED_AT`             | `SEG_FECHA_REPORTE`                | Sobrescribir el default. |

> **Política**: filas con métricas obligatorias `null` se descartan al
> `rejected.csv` para diligenciar después; no se imputan ceros porque
> ensuciarían reportes.

---

## 4. Estrategia del script

- Ubicación: `scripts/initial-load/`.
- Comando: `npm run load:initial -- [--dry-run] [--strict] [--only=...] [--reset]`.
- Orden de carga (respeta FKs):
  1. `TBL_USUARIOS` + `TBL_USUARIO_ROLES`
  2. `TBL_CONTRATOS`
  3. `TBL_CONTRATO_SUPLENTES` (opcional, deriva de `supervisores_map.csv`)
  4. `TBL_CUO`
  5. `TBL_ACTIVIDADES`
  6. `TBL_MODIFICACIONES`
  7. `TBL_ADICIONES`
  8. `TBL_SEGUIMIENTOGENERAL`
  9. `TBL_SEGUIMIENTOACTIVIDAD`
- Idempotente: cada loader busca por **clave natural** antes de insertar.
- Transaccional por chunks (500 filas).
- Reporte de calidad por tabla en `reports/<timestamp>/`:
  - `inserted.csv`
  - `skipped.csv` (ya existían)
  - `rejected.csv` (datos inválidos)
  - `warnings.csv` (datos transformados con default)
- `id-map.json`: trazabilidad ExcelId → DbId.

---

## 5. Verificación post-carga

Validaciones automáticas al final:

1. **Conteos**: filas insertadas vs filas leídas (descontando rechazadas).
2. **Integridad referencial**: ningún `CUO.CON_ID`, `ACT.CUO_ID`, `MOD.CON_ID`,
   `ADI.CON_ID`, `SEG.CON_ID`, `SEG.ACT_ID` huérfano.
3. **Reconciliación financiera**: para cada contrato,
   `CON_VALOR_INI + Σ ADI_VALOR_ADICION ≈ CON_VALOR_TOTAL` (tolerancia 1 COP).
4. **Fechas**: ninguna `CON_FECHA_TER_ACT < CON_FECHA_TER_INI`.

Si alguna validación falla, exit code distinto a 0 y resumen en stderr.

---

## 6. Riesgos abiertos

- **Coordenadas inválidas** (~30% de los CUOs): se cargan con `0,0` y prefijo
  `[COORDS_PENDIENTES]` en la descripción. Requieren limpieza posterior.
- **Seguimientos sin métricas** (~80% de las 22k filas): se descartan al CSV
  para diligenciar luego.
- **Supervisores con nombres compuestos** (e.g. `"CARLINA PABON MUÑOZ-CAROLINA CORREA"`):
  el CSV manual debe decidir qué cédula usar (titular).
- **Encoding** del Excel (algunos nombres tienen ñ/acentos corrompidos): el
  script normaliza con `String.prototype.normalize('NFD')` antes de comparar.
- **Producción**: la primera ejecución debe ser contra **QA**. La carga real a
  producción se hará en una ventana planificada con backup previo.
