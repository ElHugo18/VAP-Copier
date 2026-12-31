# VAP Copier

Sistema web responsive para venta y alquiler de fotocopiadoras, insumos y repuestos.

## Ejecutar

```powershell
cd "c:\Users\victo\Documents\Visual Studio Code\vap-copier"
npm start
```

Abrir `http://localhost:8080`.

## Configurar APIsPERU (DNI/RUC y Facturación Electrónica)

Las consultas de identidad y la emisión de comprobantes electrónicos pasan por el servidor Node (`server.js`) para no exponer tokens en el navegador.

### Consultas de DNI (RENIEC) y RUC (SUNAT)

Usa el servicio `https://dniruc.apisperu.com/api/v1` (el token se envía como parámetro `?token=...`):

- DNI: `GET https://dniruc.apisperu.com/api/v1/dni/{numero}?token={TOKEN}`
- RUC: `GET https://dniruc.apisperu.com/api/v1/ruc/{numero}?token={TOKEN}`

Configuración en PowerShell:

```powershell
$env:DOCUMENT_PROVIDER="apisperu"
$env:APISPERU_DNI_RUC_TOKEN="TU_TOKEN_DNI_RUC"
npm start
```

### Facturación Electrónica (Boletas y Facturas SUNAT)

Usa el servicio `https://facturacion.apisperu.com/api/v1` (el token de empresa se envía como `Authorization: Bearer {TOKEN}`):

- Emisión: `POST /api/facturacion/emitir` → `POST /api/v1/invoice/send`
- PDF oficial (con QR): `POST /api/facturacion/pdf` → `POST /api/v1/invoice/pdf`
- XML firmado: `POST /api/facturacion/xml` → `POST /api/v1/invoice/xml`

Variables de entorno:

```powershell
$env:APISPERU_FACTURACION_TOKEN="TU_TOKEN_FACTURACION"
$env:APISPERU_FACTURACION_URL="https://facturacion.apisperu.com/api/v1"
$env:COMPANY_UBIGEO="170101"
$env:COMPANY_DEPARTAMENTO="MADRE DE DIOS"
$env:COMPANY_PROVINCIA="TAMBOPATA"
$env:COMPANY_DISTRITO="TAMBOPATA"
```

*(Opcionalmente también acepta `COMPANY_RUC`, `COMPANY_RAZON_SOCIAL`, `COMPANY_NOMBRE_COMERCIAL` y `COMPANY_DIRECCION`; por defecto usa los datos de VAP COPIER E.I.R.L.).*

> **Importante:** `APISPERU_DNI_RUC_TOKEN` y `APISPERU_FACTURACION_TOKEN` son tokens **distintos** emitidos en el panel de APIsPERU. Nunca los pongas dentro de JavaScript, HTML o archivos versionados.

### Modo de prueba local (sin tokens)

```powershell
$env:DOCUMENT_PROVIDER="mock"
npm start
```

## PostgreSQL/Supabase

Ejecute `database/schema.sql`. Para desarrollo local se pueden definir `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `js/config/env.js`; para producción use variables del servidor de alojamiento.

En un alojamiento Node, configure `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `REQUIRE_REMOTE_DATA=true` como variables del servicio. La clave anon/publicable se entrega al navegador y no sustituye las políticas RLS; nunca configure `service_role` en el frontend. Ejecute el esquema SQL, cree usuarios desde **Supabase Auth** y desactive el registro público. Las tablas solo permiten operaciones a usuarios autenticados. El login de la app usa correo y contraseña.

En modo cloud, las sesiones se cierran tras 15 minutos sin actividad (teclado, toque, clic o desplazamiento). La cuenta regresiva se comparte entre pestañas; al vencer, se limpia la sesión local y se solicita iniciar sesión otra vez.

Sin configuración, el modo local continúa usando el almacenamiento del navegador. En producción, `REQUIRE_REMOTE_DATA=true` evita que la app caiga silenciosamente a datos locales cuando falta la configuración cloud.

Para migrar datos existentes: abre la versión local en el navegador donde se registraron, usa **Descargar respaldo local** y guarda el archivo de forma privada. En la app cloud, inicia sesión y usa **Importar respaldo**. La importación combina los registros por ID y debe hacerse solo con un respaldo confiable; el archivo contiene datos personales de clientes.

### Publicación en Render

El archivo `render.yaml` prepara el servicio Node que publica la app y el proxy de APIsPERU (consultas DNI/RUC y facturación electrónica). Conecta el repositorio desde Render como Blueprint y define allí `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APISPERU_DNI_RUC_TOKEN` y `APISPERU_FACTURACION_TOKEN` cuando se soliciten. No subas esos valores a Git. El plan `starter` del manifiesto es de pago; no confirma ni crea el servicio hasta que aceptes la publicación en Render.

Antes de abrir el sitio: ejecuta el esquema actualizado en Supabase, crea las cuentas permitidas desde **Authentication → Users** y desactiva los registros públicos. La app no tiene creación de cuenta; se ingresa con correo y contraseña. Comparte la URL publicada con los teléfonos; todos consultarán la misma base cloud.

En el módulo **Equipos**, registre cada máquina por separado y, si se alquila, asígnele un cliente y un servicio u oficina. Los cambios de cliente u oficina finalizan el alquiler anterior y conservan su historial. Al crear un informe, seleccione el cliente y la máquina alquilada para completar el área, marca, modelo y número de serie. Al agregar estas tablas a una instalación existente de Supabase, vuelva a ejecutar `database/schema.sql`.

El módulo **Proformas** permite cotizar bienes del inventario o servicios del catálogo. Las proformas de bienes incluyen cantidad, descripción, precio unitario, total, destinatario y condiciones; las de servicio técnico separan equipo, mano de obra y repuestos/materiales. Los precios y descripciones quedan guardados como snapshot en cada documento; emitir una proforma no reduce ni reserva existencias. El catálogo de servicios permite crear, editar y eliminar servicios, y las nuevas tablas cloud se crean al volver a ejecutar `database/schema.sql`. Los respaldos locales incluyen servicios y proformas.
