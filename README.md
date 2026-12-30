# VAP Copier

Sistema web responsive para venta y alquiler de fotocopiadoras, insumos y repuestos.

## Ejecutar

```powershell
cd "c:\Users\victo\Documents\Visual Studio Code\vap-copier"
npm start
```

Abrir `http://localhost:8080`.

## Configurar RENIEC y SUNAT

Las consultas pasan por el servidor Node para evitar exponer tokens en el navegador.

### Variables de entorno para DNI/RENIEC

- `RENIEC_API_URL`: URL de su proveedor autorizado. Puede incluir `{numero}`.
- `RENIEC_API_TOKEN`: token del proveedor.

### Variables de entorno para RUC/SUNAT

- `SUNAT_API_URL`: URL de su proveedor autorizado. Puede incluir `{numero}`.
- `SUNAT_API_TOKEN`: token del proveedor.

Ejemplo en PowerShell:

```powershell
$env:RENIEC_API_URL="https://proveedor.example/api/dni/{numero}"
$env:RENIEC_API_TOKEN="su-token"
$env:SUNAT_API_URL="https://proveedor.example/api/ruc/{numero}"
$env:SUNAT_API_TOKEN="su-token"
npm start
```

Sin credenciales, el sistema responde con un mensaje de configuración requerida. No se utilizarán datos simulados.

RENIEC maneja datos personales protegidos y normalmente requiere contratación de un proveedor autorizado o integración gubernamental. El sistema mantiene los secretos únicamente en el backend.

## Configurar consultas REST de terceros

Las consultas pasan por el servidor Node para evitar exponer tokens en el navegador. Hay dos modos:

### Modo de prueba

Es el modo predeterminado:

```powershell
$env:DOCUMENT_PROVIDER="mock"
npm start
```

### API Perú

Configure las URLs que entregue su proveedor. Estas pueden contener `{numero}`:

```powershell
$env:DOCUMENT_PROVIDER="apiperu"
$env:APIPERU_DNI_URL="https://api.delproveedor.example/dni/{numero}"
$env:APIPERU_RUC_URL="https://api.delproveedor.example/ruc/{numero}"
$env:APIPERU_TOKEN="SU_TOKEN"
npm start
```

También admite credenciales separadas:

- `APIPERU_DNI_TOKEN`
- `APIPERU_RUC_TOKEN`
- `RENIEC_API_URL` y `RENIEC_API_TOKEN`
- `SUNAT_API_URL` y `SUNAT_API_TOKEN`

La API enviará el token como `Authorization: Bearer TOKEN`. Las respuestas comunes de DNI y RUC se normalizan automáticamente antes de llenar el formulario.

RENIEC maneja datos personales protegidos y requiere un proveedor autorizado o integración gubernamental. No envíes credenciales al frontend ni las publiques en Git.

## Decolecta

Decolecta ofrece consultas REST mediante su API hospedada en `api.decolecta.com`.

Endpoints utilizados:

- DNI: `https://api.decolecta.com/v1/reniec/dni?numero=46027897`
- RUC: `https://api.decolecta.com/v1/sunat/ruc?numero=20601030013`

Configuración en PowerShell:

```powershell
npm run start:decolecta
```

La primera vez, el script solicitará el token de forma oculta y no lo dejará escrito en el historial de comandos. Después de validarlo, lo guardará cifrado con DPAPI en el perfil local de Windows y lo reutilizará en futuros inicios. El token solo puede descifrarse desde la misma cuenta de Windows y el mismo equipo. Pegue el token únicamente en el aviso de la terminal y presione Enter.

Para borrar el token guardado, elimine `%LOCALAPPDATA%\VAP Copier\decolecta-token.dpapi`. Si el token deja de ser válido, actualice o elimine ese archivo y vuelva a iniciar el script para ingresar uno nuevo.

También puede configurarlo manualmente:

```powershell
$env:DOCUMENT_PROVIDER="decolecta"
$env:DECOLECTA_API_TOKEN="PEGAR_AQUI_EL_TOKEN"
npm start
```

Este modo manual requiere configurar las variables cada vez que abra una terminal nueva. El token se enviará como:

```text
Authorization: Bearer TU_TOKEN
```

No configure el token dentro de JavaScript, HTML o archivos versionados. Cada consulta consume una petición del plan activo de Decolecta.

## PostgreSQL/Supabase

Ejecute `database/schema.sql`. Para desarrollo local se pueden definir `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `js/config/env.js`; para producción use variables del servidor de alojamiento.

En un alojamiento Node, configure `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `REQUIRE_REMOTE_DATA=true` como variables del servicio. La clave anon/publicable se entrega al navegador y no sustituye las políticas RLS; nunca configure `service_role` en el frontend. Ejecute el esquema SQL, cree usuarios desde **Supabase Auth** y desactive el registro público. Las tablas solo permiten operaciones a usuarios autenticados. El login de la app usa correo y contraseña.

En modo cloud, las sesiones se cierran tras 15 minutos sin actividad (teclado, toque, clic o desplazamiento). La cuenta regresiva se comparte entre pestañas; al vencer, se limpia la sesión local y se solicita iniciar sesión otra vez.

Sin configuración, el modo local continúa usando el almacenamiento del navegador. En producción, `REQUIRE_REMOTE_DATA=true` evita que la app caiga silenciosamente a datos locales cuando falta la configuración cloud.

Para migrar datos existentes: abre la versión local en el navegador donde se registraron, usa **Descargar respaldo local** y guarda el archivo de forma privada. En la app cloud, inicia sesión y usa **Importar respaldo**. La importación combina los registros por ID y debe hacerse solo con un respaldo confiable; el archivo contiene datos personales de clientes.

### Publicación en Render

El archivo `render.yaml` prepara el servicio Node que publica la app y el proxy de Decolecta. Conecta el repositorio desde Render como Blueprint y define allí `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `DECOLECTA_API_TOKEN` cuando se soliciten. No subas esos valores a Git. El plan `starter` del manifiesto es de pago; no confirma ni crea el servicio hasta que aceptes la publicación en Render.

Antes de abrir el sitio: ejecuta el esquema actualizado en Supabase, crea las cuentas permitidas desde **Authentication → Users** y desactiva los registros públicos. La app no tiene creación de cuenta; se ingresa con correo y contraseña. Comparte la URL publicada con los teléfonos; todos consultarán la misma base cloud.

En el módulo **Equipos**, registre cada máquina por separado y, si se alquila, asígnele un cliente y un servicio u oficina. Los cambios de cliente u oficina finalizan el alquiler anterior y conservan su historial. Al crear un informe, seleccione el cliente y la máquina alquilada para completar el área, marca, modelo y número de serie. Al agregar estas tablas a una instalación existente de Supabase, vuelva a ejecutar `database/schema.sql`.

El módulo **Proformas** permite cotizar bienes del inventario o servicios del catálogo. Las proformas de bienes incluyen cantidad, descripción, precio unitario, total, destinatario y condiciones; las de servicio técnico separan equipo, mano de obra y repuestos/materiales. Los precios y descripciones quedan guardados como snapshot en cada documento; emitir una proforma no reduce ni reserva existencias. El catálogo de servicios permite crear, editar y eliminar servicios, y las nuevas tablas cloud se crean al volver a ejecutar `database/schema.sql`. Los respaldos locales incluyen servicios y proformas.
