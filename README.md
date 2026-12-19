# 🍰 Proyecto Pastelería — Plataforma ERP + E-commerce

Sistema integral para una pastelería: un **backend de microservicios** (FastAPI + Docker) que gestiona ventas, inventario, clientes, nómina, finanzas y facturación electrónica, más **dos frontends** en Next.js: un **panel interno** para el personal y una **tienda web** para los clientes.

---

## 📑 Tabla de contenido

1. [¿Qué es el proyecto?](#-qué-es-el-proyecto)
2. [Arquitectura](#-arquitectura)
3. [Tecnologías](#-tecnologías)
4. [Estructura del proyecto](#-estructura-del-proyecto)
5. [Puesta en marcha](#-puesta-en-marcha)
6. [Roles y permisos](#-roles-y-permisos)
7. [La tienda web (e-commerce)](#-la-tienda-web-e-commerce)
8. [El panel interno](#-el-panel-interno)
9. [Flujos clave explicados](#-flujos-clave-explicados)
10. [Facturación y correo](#-facturación-y-correo)
11. [Notificaciones por WhatsApp](#-notificaciones-por-whatsapp)
12. [Seguridad](#-seguridad)
13. [Operación y mantenimiento](#-operación-y-mantenimiento)

---

## 🎯 ¿Qué es el proyecto?

Es una plataforma genérica que cubre de punta a punta la operación de una pastelería con varias sedes. Cada negocio la personaliza con su propio nombre, logo, colores y datos de contacto desde el panel interno:

- **Vender en mostrador (POS)** y **por internet (tienda web)**.
- **Pedidos por encargo**: el cliente elige sucursal y día de entrega.
- **Pagos con QR Bre-B (vía Factus Pay)**: en la tienda y en el POS el cobro por transferencia genera un código QR que se paga desde la app de cualquier banco, Nequi o Daviplata, y el sistema registra el pago solo apenas llega, sin que nadie tenga que confirmarlo. En el mostrador también se cobra en efectivo.
- **Inventario con recetas**: cada producto consume insumos; el sistema calcula qué comprar.
- **Fidelización**: los clientes acumulan puntos y suben de nivel (Bronce → Plata → Oro).
- **Facturación electrónica** ante la DIAN (vía Factus), opcional en cada venta, con nota crédito al anular, y **nómina electrónica**.
- **Finanzas**: ingresos, egresos y reportes.
- **Pantalla del cliente** en el punto de venta: un segundo monitor mirando al cliente que muestra lo que el cajero va agregando, el total, las vueltas y el QR de pago.
- **Notificaciones** al cliente por WhatsApp y **factura por correo**.
- **Asistente virtual con IA (Gemini)** en la tienda web: el cliente pregunta cómo va su pedido, precios, sedes, horarios, formas de pago o sus puntos, y el asistente responde con los datos reales del sistema.

---

## 🏗️ Arquitectura

El sistema usa **microservicios** detrás de un **API Gateway**. Cada servicio es independiente, tiene su propia responsabilidad y se comunica con los demás por HTTP. Una clave interna (`X-Internal-Key`) protege las llamadas entre servicios.

```
                 ┌─────────────────┐      ┌─────────────────┐
   Clientes ───► │  Tienda web     │      │  Panel interno  │ ◄─── Personal
                 │  (Next.js :3000)│      │  (Next.js :3001)│
                 └────────┬────────┘      └────────┬────────┘
                          │   (patrón BFF: el servidor de Next
                          │    habla con el gateway, nunca el navegador)
                          ▼                         ▼
                 ┌──────────────────────────────────────────┐
                 │          API Gateway  (:8000)             │
                 └───┬───────┬───────┬───────┬───────┬───────┘
          ┌──────────┘   ┌───┘   ┌───┘   ┌───┘   └───────┐
          ▼              ▼       ▼       ▼               ▼
      ┌────────┐  ┌───────────┐ ┌──────┐ ┌───────┐  ┌──────────┐
      │ auth   │  │inventario │ │ventas│ │ rrhh  │  │ clientes │  ...
      │ :8001  │  │  :8002    │ │:8004 │ │ :8003 │  │  :8006   │
      └────────┘  └───────────┘ └──────┘ └───────┘  └──────────┘
          │              │          │        │            │
          └──────────────┴────┬─────┴────────┴────────────┘
                               ▼
                 ┌──────────────┐   ┌──────────────┐
                 │ PostgreSQL   │   │  MongoDB      │
                 │ (datos)      │   │ (catálogo     │
                 │              │   │  público)     │
                 └──────────────┘   └──────────────┘
```

**¿Por qué dos bases de datos?** PostgreSQL es la fuente de verdad (pedidos, usuarios, inventario). MongoDB guarda el **catálogo público** optimizado para lectura rápida en la tienda (patrón CQRS): cuando se crea o edita un producto, se publica a Mongo automáticamente.

### Servicios del backend

| Servicio        | Puerto | Responsabilidad |
|-----------------|:------:|-----------------|
| `api_gateway`   | 8000   | Puerta de entrada única; enruta a los servicios y sirve las imágenes (`/static`). |
| `auth_service`  | 8001   | Usuarios, login, roles, tokens, recuperación de contraseña, envío de correos. |
| `inventario`    | 8002   | Insumos, stock, productos, presentaciones, recetas, imágenes, catálogo público. |
| `rrhh`          | 8003   | Empleados, sucursales, calendario de entregas, nómina electrónica. |
| `ventas`        | 8004   | Pedidos, pagos con QR Bre-B (Factus Pay), caja, plan de producción, facturación DIAN. |
| `catalogo_web`  | 8005   | Catálogo público de lectura y reseñas (sobre MongoDB). |
| `clientes`      | 8006   | Perfiles de cliente, fidelización (puntos y niveles), direcciones. |
| `finanzas`      | 8007   | Movimientos de ingreso/egreso, reportes, reversos. |
| `bot_whatsapp`  | 8008   | Notificaciones y campañas por WhatsApp. |
| `postgres_db`   | 5433   | Base de datos relacional. |
| `mongo_db`      | 27017  | Base de datos del catálogo público. |

> Los puertos 5433 y 27017 están publicados solo en `127.0.0.1` (no quedan expuestos a la red).

---

## 🧰 Tecnologías

- **Backend:** Python 3.11, FastAPI, SQLAlchemy, Pydantic, PostgreSQL 15, MongoDB 6, httpx.
- **Frontends:** Next.js 14.2 (App Router), React 18, TypeScript, Tailwind CSS.
- **Infra:** Docker + Docker Compose.
- **Integraciones:** Factus (facturación y nómina electrónica DIAN), Factus Pay (cobros con QR Bre-B), SMTP (Gmail), WhatsApp Cloud API, Google Gemini (asistente de la tienda).

---

## 📁 Estructura del proyecto

```
pasteleria/
├── api_gateway/        # Puerta de entrada (enrutado + imágenes)
├── auth_service/       # Autenticación, usuarios, roles, correo
├── inventario/         # Insumos, productos, recetas, catálogo
├── rrhh/               # Empleados, sucursales, nómina
├── ventas/             # Pedidos, pagos, caja, facturación
├── catalogo_web/       # Catálogo público (lectura) + reseñas
├── clientes/           # Fidelización (puntos, niveles)
├── finanzas/           # Ingresos, egresos, reportes
├── bot_whatsapp/       # Notificaciones por WhatsApp
├── pasteleria_interno/ # Panel interno (Next.js, puerto 3001)
├── pasteleria_tienda/  # Tienda web (Next.js, puerto 3000)
├── productos/          # Imágenes de productos (para carga inicial)
├── scripts/            # Prueba de humo, respaldo y restauración
├── docker-compose.yml  # Orquestación de todos los servicios
└── .env                # Variables de entorno (NO se sube a git)
```

Cada microservicio sigue la misma estructura interna:
```
servicio/
├── api/routes.py       # Endpoints HTTP
├── core/               # Config, seguridad
├── db/session.py       # Conexión a la base de datos
├── models/             # Tablas (SQLAlchemy)
├── schemas/            # Validación de datos (Pydantic)
├── services/           # Lógica de negocio
├── main.py             # Arranque de la app y migraciones
└── Dockerfile
```

---

## 🚀 Puesta en marcha

### Requisitos
- Docker y Docker Compose
- Node.js 20+ (para los frontends en desarrollo)

### 1. Variables de entorno
Copia `.env.example` a `.env` y completa los valores (contraseñas, claves, credenciales de Factus y SMTP). Las variables mínimas:

```env
SECRET_KEY=...                 # Firma de los tokens JWT
INTERNAL_API_KEY=...           # Clave para llamadas entre servicios
POSTGRES_PASSWORD=...          # Contraseña de la base de datos
ADMIN_EMAIL=admin@pasteleria.com   # CEO inicial (se crea al arrancar)
ADMIN_PASSWORD=...
# Correo (Gmail con contraseña de aplicación)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tucorreo@gmail.com
SMTP_PASSWORD=xxxx xxxx xxxx xxxx
SMTP_FROM=tucorreo@gmail.com   # El nombre visible lo toma de la tienda
```

### 2. Levantar el backend
```bash
docker compose up -d --build
```
Esto arranca las dos bases de datos y los nueve servicios. Comprueba el estado:
```bash
docker compose ps
```
El gateway queda en `http://localhost:8000` (su `/docs` muestra la API).

### 3. Levantar los frontends
**Tienda web** (puerto 3000):
```bash
cd pasteleria_tienda
npm install
npm run dev
```
**Panel interno** (puerto 3001):
```bash
cd pasteleria_interno
npm install
npm run dev
```
Cada frontend necesita su `.env.local` (copiar de `.env.local.example`):
```env
GATEWAY_URL=http://localhost:8000
SESSION_SECRET=una-clave-larga-y-aleatoria
```

| App | URL |
|-----|-----|
| Tienda web | http://localhost:3000 |
| Panel interno | http://localhost:3001 |
| API (Swagger) | http://localhost:8000/docs |

---

## 👥 Roles y permisos

Cada usuario tiene **un** rol que define qué puede ver y hacer. La seguridad real la impone el backend en cada endpoint; el frontend solo adapta el menú.

| Rol | Qué puede hacer |
|-----|-----------------|
| **CEO** | Acceso total: todos los módulos, incluida la administración. Es el dueño. |
| **GERENTE** | Casi todo menos finanzas/nómina y crear otros CEO/gerentes. |
| **VENDEDOR** | POS, pedidos, caja, clientes y cocina de **su** sucursal. |
| **PASTELERA** | Cocina y producción (ve todos los pedidos a preparar). |
| **CONTADOR** | Finanzas, nómina y reportes. |
| **CLIENTE** | Solo la tienda web (no entra al panel interno). |

> El personal de sucursal (vendedor, pastelera) solo opera en la sede asignada en su cuenta.

---

## 🛒 La tienda web (e-commerce)

Tienda pública con el nombre, el logo y los colores de cada pastelería. Puerto **3000**.

### Catálogo (inicio)
Hero de bienvenida, buscador, filtro por categoría, orden (novedades, mejor calificados, precio) y grilla de productos con foto, calificación y precio.

![Inicio de la tienda](docs/capturas/tienda-inicio.png)
![Catálogo de productos](docs/capturas/tienda-catalogo.png)

En el celular la tienda se ajusta al ancho de la pantalla.

<img src="docs/capturas/tienda-movil.png" alt="Tienda en el celular" width="280">

### Detalle de producto
Galería de fotos, descripción, selección de presentación (porción, torta entera, para 10/20/30 personas…), cantidad y botones de agregar o comprar. Incluye reseñas.

![Detalle de producto](docs/capturas/tienda-producto.png)
![Reseñas](docs/capturas/tienda-resenas.png)

### Carrito y checkout
El carrito vive en el navegador. En el checkout el cliente **inicia sesión**, elige **sucursal** y **día de entrega** (respetando la anticipación mínima y el calendario de cada sede), tipo de entrega (recoger o domicilio) y paga.

![Carrito](docs/capturas/tienda-carrito.png)
![Checkout](docs/capturas/tienda-checkout.png)

### Pago con QR Bre-B
Al confirmar el pedido se muestra el código QR de Factus Pay, que se escanea con la app de cualquier banco, Nequi o Daviplata. La página revisa el pago cada pocos segundos y cuando llega muestra el pedido como pagado, sin que el cliente tenga que confirmar nada.

![Esperando el pago](docs/capturas/tienda-pago-qr.png)
![Pedido pagado](docs/capturas/tienda-pagado.png)

### Mi cuenta
El cliente edita sus datos (nombre, teléfono, dirección, ciudad, cumpleaños, preferencias de promociones) y ve sus **puntos y nivel** de fidelización.

![Mi cuenta](docs/capturas/tienda-mi-cuenta.png)

### Mis pedidos
Historial de pedidos con su estado de pago y entrega.

![Mis pedidos](docs/capturas/tienda-mis-pedidos.png)

### Asistente virtual
Botón flotante de chat en todas las páginas. Usa la API de **Google Gemini** con *function calling*: el modelo decide qué consultar y el servidor de Next (BFF) ejecuta solo lecturas contra el gateway, con la sesión del propio cliente, así que nunca ve pedidos de otra persona. Puede consultar el estado de los pedidos del cliente (pago, preparación y entrega), buscar productos con sus precios, dar las sedes, horarios, días cerrados, formas de pago y domicilios, y decir los puntos y el nivel. La clave de Gemini vive solo en el servidor (`GEMINI_API_KEY` en `pasteleria_tienda/.env.local`) y el chat tiene límite de mensajes por minuto.

![Asistente virtual](docs/capturas/tienda-asistente.png)

### Login / registro / recuperar contraseña
Registro público (crea cuenta de CLIENTE), inicio de sesión y recuperación de contraseña por correo.

![Login](docs/capturas/tienda-login.png)

---

## 🗂️ El panel interno

Herramienta del personal. Puerto **3001**. El menú lateral muestra solo los módulos permitidos según el rol.

![Panel de inicio](docs/capturas/interno-panel.png)

### Punto de venta (POS)
Catálogo con foto; al tocar un producto se abre su detalle para elegir presentación y cantidad. Carrito lateral, cliente (express o búsqueda), cobro total o abono (mínimo la mitad), elección de día de entrega ("para hoy" o encargo), y factura.

![POS](docs/capturas/interno-pos.png)
![Cobro con abono](docs/capturas/interno-pos-cobro.png)

### Pantalla del cliente
Desde el POS, el botón **«🖥 Pantalla cliente»** abre una ventana que se lleva al monitor que mira al cliente y se pone en pantalla completa. Muestra una bienvenida con fotos de los productos, el último producto agregado en grande, el pedido como un tiquete con el total, los puntos que suma el cliente, el efectivo recibido y las vueltas, el **QR de Factus Pay** para que el cliente pague desde su lado y un agradecimiento al terminar. Usa el nombre, el logo y el color de la tienda. La caja y la pantalla se comunican con `BroadcastChannel` del navegador, así que se actualiza al instante y sin pasar por el servidor (las dos ventanas deben estar en el mismo navegador del mismo PC).

![Pantalla del cliente](docs/capturas/interno-pantalla-cliente.png)
![Pantalla del cliente con el QR de pago](docs/capturas/interno-pantalla-cliente-qr.png)

### Pedidos
Lista con filtros, detalle, registro de abonos y entrega.

![Pedidos](docs/capturas/interno-pedidos.png)

Si el cliente paga el saldo por transferencia, el detalle del pedido muestra el QR de Factus Pay y el pago se registra solo cuando llega. Con el pedido pagado se puede ver la factura electrónica.

![Cobro por transferencia](docs/capturas/interno-transferencia.png)
![Factura del pedido](docs/capturas/interno-factura.png)

### Cocina
Tres pestañas (para hoy / mañana / próximos). El personal marca En preparación → Listo; al marcar Listo se avisa al cliente por WhatsApp.

![Cocina](docs/capturas/interno-cocina.png)

### Vitrina
Productos ya preparados que están en el mostrador por sede. Se registra lo que se produce y las mermas, y las ventas para hoy descuentan de aquí.

![Vitrina](docs/capturas/interno-vitrina.png)

### Producción
Plan por día: qué productos preparar y qué insumos se necesitan según las recetas, con lo que falta comprar.

![Producción](docs/capturas/interno-produccion.png)

### Inventario
Tres pestañas: Stock por sucursal, Insumos (crear, editar, comprar, ajustar) y Kardex (movimientos).

![Inventario](docs/capturas/interno-inventario.png)

### Catálogo
Productos y presentaciones (precio, IVA, activo). Botones para gestionar **fotos** y **receta** (insumos que consume cada presentación), y para eliminar presentaciones.

![Catálogo](docs/capturas/interno-catalogo.png)

### Clientes
Directorio con búsqueda y filtro por nivel. Ficha del cliente con nombre, teléfono, puntos, nivel e historial de movimientos. Permite canjear y ajustar puntos.

![Clientes](docs/capturas/interno-clientes.png)

### Caja
Abrir y cerrar turno con arqueo de efectivo.

![Caja](docs/capturas/interno-caja.png)

### Finanzas
Resumen de ingresos, egresos y balance; movimientos manuales; reportes por categoría y sucursal; exportar CSV.

![Finanzas](docs/capturas/interno-finanzas.png)

### Reportes
Reporte de ventas del periodo: vendido, cobrado, por cobrar, ticket promedio, top de productos y ventas por día.

![Reportes](docs/capturas/interno-reportes.png)

### Usuarios
Alta, edición, activación y roles del personal.

![Usuarios](docs/capturas/interno-usuarios.png)

### Recursos humanos
Empleados (vinculados a una cuenta de usuario) y sucursales con su calendario de días cerrados.

![RRHH](docs/capturas/interno-rrhh.png)

### Nómina
Pagos por periodo con cálculo de aportes de ley, resumen del mes y comprobante DIAN (PDF/XML).

![Nómina](docs/capturas/interno-nomina.png)

### Personalizar tienda
Nombre, logo, colores, portada y datos de contacto de la tienda en línea, entregas a domicilio y plantilla del correo de la factura, con vista previa.

![Personalizar tienda](docs/capturas/interno-personalizar.png)
![Correo de la factura](docs/capturas/interno-personalizar-correo.png)

---

## 🔄 Flujos clave explicados

### Compra web de principio a fin
1. El cliente arma el carrito y va al checkout.
2. Inicia sesión (o se registra). **No se puede comprar sin cuenta.**
3. Elige sucursal y día de entrega (mínimo 3 días de anticipación, según configuración).
4. Confirma: el pedido se crea como **E-commerce** y queda **pendiente de pago**, y Factus Pay genera un **código QR Bre-B** por el valor del pedido.
5. El cliente escanea el QR con la app de su banco. La página revisa el pago cada 5 segundos (y el servidor cada minuto, o al instante si llega el webhook de Factus Pay); cuando el pago llega, el pedido pasa a **pagado** y se dispara:
   - Emisión de **factura electrónica** (Factus) y envío al **correo** del cliente.
   - Acreditación de **puntos** de fidelización.
   - Descuento de **inventario**.
   - Registro del **ingreso** en finanzas.
   - Aviso al cliente por WhatsApp de que su pago fue recibido.
6. El pedido entra a **cocina**; al quedar Listo y Entregado, se notifica al cliente.

> En compras web el cliente paga el **100%**; en el POS se admite abono (mínimo la mitad).

### Pedido por encargo y producción
Cada presentación de un producto tiene una **receta** (insumos y cantidades). El **plan de producción** agrupa los pedidos por día y sucursal, calcula los insumos necesarios y muestra cuánto **falta comprar** comparando contra el stock.

### Fidelización
Cada compra acredita puntos (1 punto por cada $1.000, configurable). Los puntos históricos definen el **nivel**: Bronce → Plata → Oro. Los puntos se pueden **canjear** o **ajustar** desde el panel.

---

## 🧾 Facturación y correo

- **Facturación electrónica DIAN** mediante **Factus**. Al pagarse un pedido se emite la factura; el sistema guarda CUFE, número y enlace público.
- **Factura por correo:** cuando la factura queda emitida, se envía automáticamente al correo del cliente con el **PDF adjunto**. El envío es idempotente (no se duplica) y se reintenta si algo falla.
- **Nómina electrónica:** los pagos de nómina generan su comprobante localmente. La integración con la API de nómina de Factus queda lista pero apagada, porque Factus solo la habilita con un paquete pago; se prende con `FACTUS_NOMINA_ACTIVA=true` y su rango en `FACTUS_NOMINA_RANGE_ID`.
- **Correos** (recuperación de contraseña, verificación de cuenta, factura) se envían por SMTP. Sin SMTP configurado, el sistema los escribe en el log (modo desarrollo).

Correo que recibe el cliente y la factura en PDF que llega adjunta (validada por la DIAN en el ambiente de pruebas de Factus):

![Correo con la factura](docs/capturas/correo-factura.png)

<img src="docs/capturas/factura-pdf.png" alt="Factura electrónica en PDF" width="520">

---

## 💬 Notificaciones por WhatsApp

El servicio `bot_whatsapp` envía los avisos al cliente con la **WhatsApp Cloud API** de Meta, usando plantillas aprobadas para que el mensaje llegue aunque el cliente no haya escrito antes. Solo se envían si el cliente tiene un teléfono registrado, y si el envío falla el pedido sigue su curso normal.

| Aviso | Cuándo sale | Plantilla |
|-------|-------------|-----------|
| Pago recibido | Al registrarse un pago en la tienda o en el POS, con el saldo pendiente y la fecha de entrega | `pago_recibido` |
| Pedido listo | Cuando cocina marca el pedido como listo, con la sede donde lo espera o si va a domicilio | `pedido_listo` |
| Pedido entregado | Al entregar el pedido, con la invitación a calificar los productos en la tienda | `pedido_entregado` |

Los nombres de las plantillas se configuran con `WHATSAPP_PLANTILLA_PAGO`, `WHATSAPP_PLANTILLA_LISTO` y `WHATSAPP_PLANTILLA_ENTREGADO`. El recordatorio del día antes de la entrega está programado pero apagado (`RECORDATORIO_ACTIVO=false`) hasta que tenga su plantilla.

<img src="docs/capturas/whatsapp-avisos.png" alt="Avisos de pedido listo y entregado por WhatsApp" width="320">

---

## 🔐 Seguridad

- **Autenticación JWT.** Access token corto + refresh token de un solo uso. Al renovar se revalida que el usuario siga activo.
- **Patrón BFF en los frontends.** Los tokens del backend se guardan en una **cookie httpOnly firmada** que solo lee el servidor de Next; nunca viajan al navegador. Así un XSS no puede robar la sesión.
- **Contraseñas** con bcrypt. Mínimo 8 caracteres con letras y números.
- **Bloqueo por intentos** fallidos de login.
- **Clave interna** (`X-Internal-Key`) para las llamadas entre microservicios; las rutas internas no son accesibles desde fuera del gateway.
- **Aislamiento por sucursal:** el personal de tienda solo ve y opera lo de su sede.
- **Registro público** siempre crea rol CLIENTE (no se puede escalar privilegios desde el registro).

---

## 🛠️ Operación y mantenimiento

Los scripts están en `scripts/` (PowerShell):

| Script | Para qué |
|--------|----------|
| `prueba_humo.ps1` | Prueba de humo end-to-end de todos los servicios. |
| `respaldo.ps1` | Respaldo de las bases de datos. |
| `restaurar.ps1` | Restauración desde un respaldo. |

**Comandos útiles:**
```bash
docker compose ps                      # Estado de los servicios
docker compose logs -f ventas          # Ver logs de un servicio
docker compose up -d --build ventas    # Reconstruir un servicio tras cambiar su código
docker compose restart auth_service    # Reiniciar (solo relee variables de entorno)
```

> ⚠️ El código de los servicios se copia dentro de la imagen de Docker. Si cambias código de un servicio, usa `up -d --build <servicio>` (un simple `restart` no toma los cambios de código).

**Configuración destacable** (en `.env`):
- `ANTICIPACION_MINIMA_DIAS_ECOMMERCE` (por defecto 3): días mínimos de anticipación para pedidos web.
- `ABONO_MINIMO_FRACCION` (0.5): abono mínimo del primer pago en el POS.
- `PESOS_POR_PUNTO` (1000): pesos de compra por cada punto.
- `FACTUS_PAY_EMAIL` y `FACTUS_PAY_PASSWORD`: cuenta de [Factus Pay](https://pay-developers.factus.com.co) para cobrar con QR Bre-B. Con ellas, cada pago en línea o por transferencia crea un recaudo con su QR, el sistema lo consulta cada minuto y registra el pago cuando llega; si el QR vence o falla, genera otro. En el sandbox, los pagos de prueba se hacen escaneando el QR con el [simulador de Factus Pay](https://pay-api-sandbox.factus.com.co/simulator). Factus Pay cobra desde $10.000. `FACTUS_PAY_URL` apunta al sandbox (`https://pay-api-sandbox.factus.com.co`); en producción, `https://pay-api.factus.com.co`.
- `FACTUS_PAY_WEBHOOK_KEY`: opcional. Si el sistema está publicado con HTTPS, en el panel de Factus Pay se registra el webhook `https://<api>/ventas/pagos/factus-pay/webhook` con esta misma llave, y el pago se confirma en segundos sin esperar la consulta de cada minuto.

---

Proyecto de grado — plataforma ERP + e-commerce para pastelerías 💗
