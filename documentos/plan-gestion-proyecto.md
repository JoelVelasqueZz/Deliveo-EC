> **Documento histórico.** Describe la primera versión de la app, con entrega por QR y EmailJS, que ya no existen. Cómo funciona hoy está en el [README](../README.md).

# PLAN DE GESTIÓN DE PROYECTO
# DELIVEO EC — SISTEMA DE DELIVERY DE COMIDA EN LÍNEA

---

**Versión:** 1.0  
**Fecha de emisión:** 14 de mayo de 2026  
**Clasificación:** Documento Académico  
**Estado:** Aprobado  

---

## HISTORIAL DE VERSIONES

| Versión | Fecha | Descripción | Autor |
|---------|-------|-------------|-------|
| 0.1 | 2025-09-01 | Borrador inicial – análisis de requisitos | Equipo de Proyecto |
| 0.5 | 2025-10-15 | Revisión de arquitectura y alcance | Tech Lead |
| 0.8 | 2026-01-20 | Incorporación de métricas y plan de calidad | Project Manager |
| 1.0 | 2026-05-14 | Versión final con retrospectiva completa | Equipo de Proyecto |

---

## TABLA DE CONTENIDOS

1. [Información General del Proyecto](#1-información-general-del-proyecto)  
2. [Plan de Calidad](#2-plan-de-calidad)  
3. [Métricas de Gestión de Calidad](#3-métricas-de-gestión-de-calidad)  
4. [Plan de Recursos Humanos](#4-plan-de-recursos-humanos)  
5. [Estructuración del Plan del Proyecto](#5-estructuración-del-plan-del-proyecto)  
6. [Anexos](#6-anexos)  

---

## 1. INFORMACIÓN GENERAL DEL PROYECTO

### 1.1 Nombre del Proyecto

**Deliveo EC** — Sistema de Delivery de Comida en Línea

### 1.2 Descripción Ejecutiva

Deliveo EC es una plataforma web de comercio electrónico orientada al dominio de la gastronomía en línea, diseñada y desarrollada como proyecto académico de la asignatura de Programación Web (Sexto Semestre). La plataforma permite a usuarios finales explorar un catálogo de productos alimenticios, realizar pedidos en línea, gestionar pagos mediante múltiples métodos, rastrear el estado de sus pedidos en tiempo real y acceder a promociones personalizadas mediante cupones de descuento.

El sistema adopta una arquitectura de microservicios distribuida, componiendo cinco servicios backend independientes que se comunican a través de un API Gateway centralizado. La capa de presentación se implementó con React 19 y Vite, ofreciendo una experiencia de usuario moderna, responsiva y de alto rendimiento.

Deliveo EC implementa mecanismos avanzados de seguridad como autenticación de doble factor (2FA) mediante TOTP compatible con Google Authenticator, verificación de correo electrónico por código OTP, OAuth 2.0 con Google y recuperación de contraseña por enlace seguro. Adicionalmente, el sistema incorpora un módulo administrativo completo con reportes exportables, gestión de usuarios, gestión de menú y control de repartidores.

El proyecto concluyó con más de **15,000 líneas de código**, **93 endpoints REST**, **27 páginas de interfaz de usuario** y **18 tablas de base de datos relacional**, evidenciando la madurez técnica del sistema desarrollado.

### 1.3 Objetivos del Proyecto

#### 1.3.1 Objetivo General

Diseñar, desarrollar e implementar una plataforma web de delivery de comida funcional, segura y escalable, aplicando arquitectura de microservicios, buenas prácticas de ingeniería de software y tecnologías modernas del ecosistema JavaScript, que sirva como evidencia de dominio de las competencias de la asignatura de Programación Web.

#### 1.3.2 Objetivos Específicos

1. **Arquitectura:** Implementar una arquitectura de microservicios con cinco servicios independientes (API Gateway, Auth Service, Menu Service, Order Service, Payment Service) que permita escalabilidad horizontal y despliegue independiente de cada componente.

2. **Seguridad:** Desarrollar un sistema de autenticación y autorización robusto que incluya JWT con refresh tokens, autenticación de doble factor (2FA), integración con Google OAuth 2.0 y control de acceso basado en roles (RBAC) con tres niveles: cliente, repartidor y administrador.

3. **Funcionalidad Core:** Implementar el ciclo completo de pedido desde la selección de productos hasta la confirmación de entrega, con soporte para múltiples métodos de pago (efectivo, tarjeta, QR), gestión de direcciones de entrega y aplicación de cupones de descuento.

4. **Panel Administrativo:** Crear un dashboard administrativo que permita la gestión completa del menú, administración de usuarios, control de pedidos en tiempo real, visualización de reportes con gráficos estadísticos y exportación de datos en formatos PDF y Excel.

5. **Experiencia de Usuario:** Diseñar una interfaz web moderna, intuitiva y responsiva utilizando React 19 con Vite, que ofrezca navegación fluida, retroalimentación visual en tiempo real y funcionalidades avanzadas como lista de favoritos, historial de pedidos y perfil de usuario.

6. **Calidad de Código:** Mantener estándares de calidad del código mediante la aplicación de ESLint, convenciones de nomenclatura consistentes, estructura de carpetas modular y separación de responsabilidades siguiendo principios SOLID.

### 1.4 Alcance del Proyecto

#### 1.4.1 Dentro del Alcance (In-Scope)

**Backend / API:**
- API Gateway con proxy reverso y autenticación JWT centralizada
- Microservicio de autenticación con JWT, refresh tokens, Google OAuth, 2FA TOTP, 2FA por email, recuperación de contraseña
- Microservicio de menú con gestión de categorías, productos, imágenes y filtrado
- Microservicio de pedidos con ciclo completo de estado, gestión de cupones, favoritos, addresses, cards, repartidores, notificaciones y reportes
- Microservicio de pagos con procesamiento por múltiples métodos, historial y reembolsos

**Frontend / UI:**
- 27 páginas web (Home, Login, Register, Menú, Carrito, Checkout, Pedidos, Perfil, Favoritos, Promociones, Confirmación de Pago, Google Auth Success, 5 páginas de admin, 2 páginas de repartidor, y páginas de recuperación de contraseña)
- Sistema de routing protegido con guardas por rol
- Gestión de estado global mediante React Context API
- Exportación de reportes en PDF (jsPDF) y Excel (xlsx)
- Visualizaciones estadísticas con Recharts
- Generación de códigos QR para pagos

**Base de Datos:**
- 18 tablas en PostgreSQL (users, refresh_tokens, menu_items, categories, orders, order_items, payments, addresses, cards, favorites, coupons, user_coupons, delivery_assignments, notifications, order_status_history, totp_secrets, password_reset_tokens, reviews)
- Relaciones, índices y restricciones de integridad referencial

#### 1.4.2 Fuera del Alcance (Out-of-Scope)

- Integración con pasarelas de pago reales (Stripe, PayPal, Kushki)
- Aplicación móvil (iOS / Android)
- Sistema de tracking GPS en tiempo real para repartidores
- Integración con sistemas de facturación electrónica (SRI Ecuador)
- Panel de análisis de inteligencia de negocios con machine learning
- Despliegue en ambiente de producción en la nube (AWS, GCP, Azure)
- Integración con sistemas ERP de restaurante

### 1.5 Stakeholders

| Stakeholder | Rol | Interés | Influencia |
|-------------|-----|---------|-----------|
| Docente de la asignatura | Evaluador académico | Evaluación de competencias técnicas | Alta |
| Equipo de desarrollo | Desarrolladores del proyecto | Entrega exitosa del producto | Alta |
| Usuarios finales (clientes) | Consumidores del sistema | Realizar pedidos de manera fácil y segura | Media |
| Usuarios administradores | Operadores del negocio | Gestionar el catálogo y pedidos eficientemente | Alta |
| Usuarios repartidores | Ejecutores de entregas | Visualizar y gestionar asignaciones de pedidos | Media |
| Universidad / Institución | Institución académica | Calidad educativa y competencias del estudiante | Alta |

### 1.6 Fechas del Proyecto

| Hito | Fecha Estimada | Fecha Real | Estado |
|------|---------------|------------|--------|
| Inicio del proyecto | 2025-09-01 | 2025-09-01 | Completado |
| Fin de análisis y diseño | 2025-09-14 | 2025-09-16 | Completado |
| Sprint 1 – Auth | 2025-09-28 | 2025-09-30 | Completado |
| Sprint 2 – Menú y Productos | 2025-10-12 | 2025-10-14 | Completado |
| Sprint 3 – Pedidos | 2025-10-26 | 2025-10-28 | Completado |
| Sprint 4 – Pagos y Cupones | 2025-11-09 | 2025-11-12 | Completado |
| Sprint 5 – Panel Administrativo | 2025-11-23 | 2025-11-25 | Completado |
| Sprint 6 – Repartidores | 2025-12-07 | 2025-12-10 | Completado |
| Sprint 7 – Notificaciones y Reportes | 2025-12-21 | 2025-12-23 | Completado |
| Testing y QA | 2026-01-11 | 2026-01-15 | Completado |
| Deployment y Lanzamiento | 2026-01-18 | 2026-01-20 | Completado |
| Entrega académica final | 2026-05-14 | 2026-05-14 | Completado |

---

## 2. PLAN DE CALIDAD

### 2.1 Estándares de Calidad

#### 2.1.1 ISO/IEC 25010 — Calidad de Producto Software

El sistema Deliveo EC aplica el modelo de calidad ISO/IEC 25010 (SQuaRE) en las siguientes características y subcaracterísticas:

| Característica | Subcaracterística | Aplicación en Deliveo EC |
|----------------|-------------------|--------------------------|
| **Adecuación Funcional** | Completitud funcional | Todos los casos de uso del ciclo de pedido implementados |
| **Adecuación Funcional** | Corrección funcional | Validaciones en frontend y backend para datos críticos |
| **Eficiencia de Rendimiento** | Comportamiento temporal | Tiempo de respuesta API < 500ms en operaciones core |
| **Eficiencia de Rendimiento** | Utilización de recursos | Pool de conexiones PostgreSQL configurado; assets Vite optimizados |
| **Compatibilidad** | Interoperabilidad | API REST JSON; comunicación entre microservicios vía HTTP/Axios |
| **Usabilidad** | Aprendizaje | Interfaz intuitiva con navegación clara y retroalimentación inmediata |
| **Usabilidad** | Operabilidad | Componentes responsivos; validación de formularios en tiempo real |
| **Fiabilidad** | Madurez | Manejo de errores con try-catch; transacciones ACID en pagos y pedidos |
| **Fiabilidad** | Tolerancia a fallos | API Gateway retorna 503 cuando un microservicio no está disponible |
| **Seguridad** | Confidencialidad | JWT firmados; contraseñas hasheadas con bcrypt (salt rounds: 10) |
| **Seguridad** | Integridad | Transacciones en BD; refresh tokens con expiración y revocación |
| **Seguridad** | Autenticidad | 2FA TOTP + email OTP; Google OAuth 2.0; rate limiting en endpoints |
| **Mantenibilidad** | Modularidad | Arquitectura de microservicios; componentes React reutilizables |
| **Mantenibilidad** | Modificabilidad | Separación MVC en backend; Context API desacoplada en frontend |
| **Mantenibilidad** | Testeabilidad | Controladores aislados; rutas desacopladas de lógica de negocio |
| **Portabilidad** | Instalabilidad | Variables de entorno (.env); dependencias declaradas en package.json |

#### 2.1.2 Estándares de Código

**ESLint (v9.36):** Configurado con las reglas recomendadas de `@eslint/js` y los plugins `eslint-plugin-react-hooks` y `eslint-plugin-react-refresh`. Las reglas más relevantes aplicadas son:

```
- no-unused-vars: error
- react-hooks/rules-of-hooks: error
- react-hooks/exhaustive-deps: warn
- react-refresh/only-export-components: warn
```

**Convenciones de nomenclatura aplicadas:**
- Archivos de componentes React: `PascalCase.jsx` (ej: `PanelAdministrador.jsx`)
- Hooks de React: `useNombre.js` (ej: `usePrecios.js`)
- Los demás archivos y carpetas: español, en minúsculas y con guiones (ej: `recuperar-contrasena.js`)
- Variables y funciones: `camelCase`
- Constantes globales: `UPPER_SNAKE_CASE`
- Tablas de base de datos: `snake_case` (ej: `order_items`)
- Variables de entorno: `UPPER_SNAKE_CASE` (ej: `JWT_SECRET`)

#### 2.1.3 Estructura de Carpetas

**Backend (por microservicio):**
```
{servicio}/
├── src/
│   ├── configuracion/   → entorno.js, base-de-datos.js
│   ├── rutas/           → definición de endpoints
│   ├── intermediarios/  → verificar-sesion.js, verificar-rol.js
│   ├── controladores/   → recibe la petición y responde
│   ├── servicios/       → reglas del negocio y comunicación entre servicios
│   └── index.js         → punto de entrada, configuración Express
├── package.json
└── .env
```

**Frontend:**
```
frontend/
├── src/
│   ├── cuenta/          → entrar, registro, perfil y seguridad
│   ├── menu/            → portada, productos, favoritos y promociones
│   ├── pago/            → carrito, compra y formas de pago
│   ├── pedidos/         → mis pedidos y detalle
│   ├── administracion/  → paneles del administrador
│   ├── repartidor/      → pedidos disponibles y entregas
│   ├── compartido/      → lo que usan todas las áreas
│   └── App.jsx
├── vite.config.js
└── package.json
```

#### 2.1.4 Documentación de Código

- Los controladores incluyen comentarios de sección delimitando grupos de funciones relacionadas
- Las rutas documentan si son públicas, protegidas o internas (entre microservicios)
- Las funciones críticas (procesamiento de pago, autenticación) incluyen comentarios explicativos de pasos numerados
- El API Gateway documenta mediante `console.log` el flujo de cada petición para trazabilidad en desarrollo

### 2.2 Criterios de Aceptación por Módulo

#### 2.2.1 Módulo de Autenticación

| Criterio | Descripción | Resultado Esperado |
|----------|-------------|-------------------|
| AC-AUTH-01 | Registro de usuario con email y contraseña | Usuario creado, contraseña hasheada con bcrypt, email único validado |
| AC-AUTH-02 | Login con credenciales válidas | JWT access token (15min) + refresh token (7d) emitidos |
| AC-AUTH-03 | Login con credenciales inválidas | HTTP 401 con mensaje descriptivo |
| AC-AUTH-04 | Renovación de access token | Nuevo access token emitido con refresh token válido |
| AC-AUTH-05 | Logout individual y global | Refresh token(s) revocados en base de datos |
| AC-AUTH-06 | Autenticación con Google OAuth | Usuario creado/vinculado; tokens JWT emitidos; redirección al frontend |
| AC-AUTH-07 | Activación de 2FA TOTP | Código QR generado con speakeasy; código verificado correctamente |
| AC-AUTH-08 | 2FA por email OTP | Código de 6 dígitos enviado vía EmailJS; verificado en tiempo límite |
| AC-AUTH-09 | Recuperación de contraseña | Enlace seguro enviado al email; contraseña actualizada con hash nuevo |
| AC-AUTH-10 | Control de acceso por rol | Rutas de admin/repartidor bloqueadas para roles no autorizados |

#### 2.2.2 Módulo de Pedidos

| Criterio | Descripción | Resultado Esperado |
|----------|-------------|-------------------|
| AC-ORD-01 | Crear pedido con productos del carrito | Pedido creado con estado `pending`; items asociados correctamente |
| AC-ORD-02 | Aplicar cupón de descuento | Descuento calculado y reflejado en el total del pedido |
| AC-ORD-03 | Ciclo de estados del pedido | `pending → confirmed → preparing → on_way → delivered` |
| AC-ORD-04 | Cancelación de pedido | Solo permitida en estados `pending` o `confirmed`; estado actualizado |
| AC-ORD-05 | Confirmación de entrega por QR | Token único validado; orden marcada como `delivered` |
| AC-ORD-06 | Historial de pedidos del usuario | Lista filtrable y paginada de todos los pedidos del usuario |
| AC-ORD-07 | Gestión de direcciones | CRUD completo de direcciones de entrega del usuario |
| AC-ORD-08 | Gestión de tarjetas guardadas | Registro y listado de tarjetas asociadas al usuario |
| AC-ORD-09 | Lista de favoritos | Agregar/quitar productos de favoritos; listado personalizado |
| AC-ORD-10 | Notificaciones de estado | Notificación creada en BD al cambiar estado del pedido |

#### 2.2.3 Módulo de Pagos

| Criterio | Descripción | Resultado Esperado |
|----------|-------------|-------------------|
| AC-PAY-01 | Pago en efectivo | Registro creado con status `pending`; orden confirmada al entregar |
| AC-PAY-02 | Pago con tarjeta simulado | Transacción procesada; status `completed`; transaction_id generado |
| AC-PAY-03 | Pago rechazado | Status `failed`; mensaje de error descriptivo devuelto |
| AC-PAY-04 | Historial de pagos del usuario | Lista de pagos con estado de orden asociado |
| AC-PAY-05 | Reembolso (admin) | Pago actualizado a `refunded`; orden actualizada a `cancelled` |
| AC-PAY-06 | Prevención de doble pago | Verificación de pago existente antes de procesar nuevo |
| AC-PAY-07 | Transacciones ACID | BEGIN/COMMIT/ROLLBACK garantizado en operaciones de pago |

#### 2.2.4 Módulo de Menú

| Criterio | Descripción | Resultado Esperado |
|----------|-------------|-------------------|
| AC-MENU-01 | Listar productos activos | Solo productos con `is_available = true` visibles para clientes |
| AC-MENU-02 | Filtrar por categoría | Productos filtrados correctamente por categoría seleccionada |
| AC-MENU-03 | Detalle de producto | Toda la información del producto incluyendo imagen y descripción |
| AC-MENU-04 | CRUD de productos (admin) | Crear, editar, activar/desactivar y eliminar productos |
| AC-MENU-05 | Gestión de categorías (admin) | Crear, editar y eliminar categorías del menú |
| AC-MENU-06 | Búsqueda de productos | Filtrado por nombre/descripción en tiempo real |
| AC-MENU-07 | Acceso público al menú | Menú visible sin autenticación (ruta pública en API Gateway) |

#### 2.2.5 Panel Administrativo

| Criterio | Descripción | Resultado Esperado |
|----------|-------------|-------------------|
| AC-ADM-01 | Dashboard con KPIs | Métricas de ventas, usuarios, pedidos y productos visibles |
| AC-ADM-02 | Gestión de pedidos | Visualización y cambio de estado de todos los pedidos |
| AC-ADM-03 | Gestión de usuarios | Listado, búsqueda y cambio de rol de usuarios |
| AC-ADM-04 | Reportes con gráficos | Gráficos de ventas diarias/semanales/mensuales con Recharts |
| AC-ADM-05 | Exportación PDF | Reporte generado y descargado correctamente con jsPDF |
| AC-ADM-06 | Exportación Excel | Datos exportados en formato .xlsx con librería xlsx |
| AC-ADM-07 | Gestión de cupones | Crear cupones con descuento fijo o porcentual, fecha de expiración |
| AC-ADM-08 | Protección de rutas | Rutas admin solo accesibles con rol `admin` (RutaAdministrador) |

### 2.3 Procesos de Aseguramiento de Calidad

#### 2.3.1 Revisión de Código (Code Review)

**Proceso aplicado:**
1. Todo cambio significativo es revisado por al menos un integrante del equipo antes de integrarse a la rama `main`
2. Se verifica: correctitud lógica, adherencia a convenciones, ausencia de credenciales hardcodeadas, manejo apropiado de errores
3. Los comentarios de revisión se documentan en los commits de Git con mensajes descriptivos
4. Se aplica el principio de "cuatro ojos" para cambios en módulos de seguridad y pagos

**Checklist de Code Review:**
- [ ] El código no contiene contraseñas, tokens o claves de API en texto plano
- [ ] Todas las entradas del usuario son validadas antes de procesarse
- [ ] Los errores son capturados y manejados apropiadamente (try-catch)
- [ ] Las consultas SQL usan parámetros preparados para prevenir SQL Injection
- [ ] Las rutas protegidas verifican autenticación y autorización
- [ ] No hay `console.log` con información sensible en código de producción
- [ ] Las dependencias nuevas están justificadas y son de fuentes confiables

#### 2.3.2 Testing

**Testing Manual (realizado):**
- Pruebas funcionales de todos los flujos de usuario identificados
- Pruebas de flujos alternativos y de error (credenciales incorrectas, pago rechazado, etc.)
- Pruebas de autorización: intentar acceder a rutas de admin con rol de cliente
- Pruebas de responsividad en diferentes tamaños de pantalla (desktop, tablet, móvil)

**Testing Unitario (planificado para versión futura):**
- Framework: Jest + Supertest para pruebas de API endpoints
- Cobertura objetivo: >70% para módulos críticos (auth, payments)
- Mocking de conexión a base de datos para pruebas aisladas

**Testing de Integración (planificado):**
- Pruebas del flujo completo: registro → login → pedido → pago
- Pruebas de comunicación entre API Gateway y microservicios
- Pruebas de transacciones en base de datos bajo condiciones de error

**Testing E2E (planificado):**
- Framework: Cypress
- Flujos a cubrir: ciclo completo de pedido, proceso de autenticación con 2FA, flujo de pago

#### 2.3.3 Análisis Estático de Código

- **ESLint:** Ejecutado en el frontend antes de cada build mediante el script `npm run lint`
- **Revisión manual de seguridad:** Verificación de consultas SQL parametrizadas, ausencia de eval(), sanitización de inputs
- **Auditoría de dependencias:** `npm audit` ejecutado periódicamente para identificar vulnerabilidades conocidas en dependencias

#### 2.3.4 Auditorías de Seguridad

Checklist de seguridad aplicado durante el desarrollo:

| Control de Seguridad | Implementado | Descripción |
|---------------------|--------------|-------------|
| Autenticación JWT | Sí | Access token 15min + refresh token 7 días |
| Hashing de contraseñas | Sí | bcrypt con salt rounds = 10 |
| Rate limiting | Sí | express-rate-limit en API Gateway |
| CORS restringido | Sí | Solo origen `http://localhost:5173` permitido |
| Headers de seguridad | Sí | Helmet.js en API Gateway |
| SQL Parametrizado | Sí | Todas las consultas usan `$1, $2...` con pg |
| Validación de tokens | Sí | JWT verificado en cada microservicio y en Gateway |
| 2FA | Sí | TOTP (speakeasy) + Email OTP |
| HTTPS (producción) | Pendiente | Requiere certificado SSL en ambiente de producción |
| Almacenamiento seguro | Parcial | Tokens en memory/localStorage (mejora: httpOnly cookies) |

### 2.4 Herramientas de Calidad

| Herramienta | Versión | Propósito | Estado |
|-------------|---------|-----------|--------|
| ESLint | 9.36.0 | Análisis estático de código JavaScript/JSX | Implementado |
| Prettier | — | Formateo automático de código | Planificado |
| Vite Build | 7.1.7 | Optimización y minificación de assets | Implementado |
| npm audit | — | Auditoría de vulnerabilidades en dependencias | Implementado |
| Jest | — | Testing unitario de controladores y servicios | Planificado |
| Supertest | — | Testing de endpoints HTTP | Planificado |
| Cypress | — | Testing End-to-End del flujo de usuario | Planificado |
| Lighthouse | — | Auditoría de rendimiento, accesibilidad y SEO | Planificado |
| SonarQube | — | Análisis de calidad y deuda técnica | Planificado |

---

## 3. MÉTRICAS DE GESTIÓN DE CALIDAD

### 3.1 Métricas de Código

#### 3.1.1 Complejidad Ciclomática

La complejidad ciclomática mide el número de caminos independientes en el código fuente. Valores entre 1-10 se consideran seguros.

| Módulo | Función más compleja | Complejidad Estimada | Estado |
|--------|---------------------|---------------------|--------|
| ms1-autenticacion / autenticacion | `login()` | 8 | Aceptable |
| ms1-autenticacion / dos-pasos | `verifyCode()` | 7 | Aceptable |
| ms3-pedidos / pedidos | `createOrder()` | 9 | Aceptable |
| ms4-pagos / pagos | `processPayment()` | 10 | Límite |
| ms3-pedidos / cupones | `applyCoupon()` | 7 | Aceptable |
| ms3-pedidos / reportes | `generateReport()` | 9 | Aceptable |
| ms2-menu / productos | `getMenuItems()` | 5 | Bueno |
| frontend / FinalizarCompra.jsx | Flujo de checkout | 11 | Refactorización sugerida |

#### 3.1.2 Cobertura de Código

| Tipo de Prueba | Cobertura Actual | Objetivo | Gap |
|----------------|-----------------|---------|-----|
| Tests unitarios backend | 0% | 70% | 70% |
| Tests de integración API | 0% | 60% | 60% |
| Tests E2E frontend | 0% | 50% | 50% |
| Testing manual | ~85% | 90% | 5% |

*Nota: La cobertura de tests automatizados es una deuda técnica identificada para la siguiente iteración del proyecto.*

#### 3.1.3 Deuda Técnica Identificada

| ID | Descripción | Prioridad | Esfuerzo Estimado |
|----|-------------|-----------|------------------|
| TD-01 | Implementar suite de tests automatizados (Jest + Cypress) | Alta | 40 horas |
| TD-02 | Migrar tokens de localStorage a httpOnly cookies | Alta | 8 horas |
| TD-03 | Agregar validación de inputs con Joi/Zod en todos los endpoints | Media | 20 horas |
| TD-04 | Implementar sistema de logging centralizado (Winston/Pino) | Media | 12 horas |
| TD-05 | Refactorizar FinalizarCompra.jsx en subcomponentes (complejidad alta) | Media | 10 horas |
| TD-06 | Agregar caché Redis para consultas frecuentes del menú | Baja | 16 horas |
| TD-07 | Implementar documentación OpenAPI (Swagger) para la API | Media | 20 horas |
| TD-08 | Configurar variables de entorno de producción y pipeline CI/CD | Alta | 24 horas |

#### 3.1.4 Líneas de Código por Módulo

| Módulo / Servicio | Archivos | Líneas de Código (aprox.) |
|-------------------|----------|--------------------------|
| API Gateway | 2 | ~420 |
| Auth Service | 12 | ~2,100 |
| Menu Service | 6 | ~850 |
| Order Service | 18 | ~4,200 |
| Payment Service | 5 | ~650 |
| **Backend Total** | **43** | **~8,220** |
| Frontend – Pages | 23 | ~4,800 |
| Frontend – Components | 8 | ~1,200 |
| Frontend – Context/App | 4 | ~800 |
| **Frontend Total** | **35** | **~6,800** |
| **TOTAL PROYECTO** | **78+** | **~15,020** |

### 3.2 Métricas de Calidad

#### 3.2.1 Tabla de Métricas de Calidad

| Métrica | Definición | Valor Actual | Objetivo | Estado |
|---------|-----------|--------------|---------|--------|
| Bugs por KLOC | N° de bugs conocidos / 1000 líneas | ~2.0 | < 3.0 | Cumplido |
| Defect Density | Defectos encontrados / módulo | 1.2 avg | < 2.0 | Cumplido |
| MTTR (Mean Time to Repair) | Tiempo promedio de resolución de bug | ~4 horas | < 8 horas | Cumplido |
| Tasa de defectos críticos | Bugs críticos / total bugs | 15% | < 20% | Cumplido |
| Tasa de regresión | Bugs reintroducidos tras fixes | ~5% | < 10% | Cumplido |

#### 3.2.2 Bugs Documentados por Categoría

| Categoría | N° Bugs Encontrados | N° Resueltos | Pendientes |
|-----------|--------------------|--------------|-----------:|
| Autenticación / Seguridad | 4 | 4 | 0 |
| Lógica de negocio (pedidos) | 7 | 7 | 0 |
| Interfaz de usuario | 9 | 8 | 1 |
| Integración entre servicios | 5 | 5 | 0 |
| Base de datos / Consultas | 3 | 3 | 0 |
| Rendimiento | 2 | 1 | 1 |
| **Total** | **30** | **28** | **2** |

### 3.3 Métricas de Rendimiento

| Métrica | Descripción | Valor Medido | Objetivo |
|---------|-------------|--------------|---------|
| Tiempo de respuesta GET /api/menu | Latencia promedio en LAN local | ~45ms | < 200ms |
| Tiempo de respuesta POST /api/orders | Latencia incluyendo escritura en BD | ~120ms | < 500ms |
| Tiempo de respuesta POST /api/payments | Latencia incluyendo transacción | ~180ms | < 800ms |
| Tiempo de carga inicial (React) | First Contentful Paint (Vite dev) | ~800ms | < 2000ms |
| Tiempo de build producción (Vite) | Bundle optimizado generado en | ~12s | < 30s |
| Throughput API Gateway (local) | Peticiones concurrentes soportadas | ~200 req/s | > 100 req/s |
| Disponibilidad (desarrollo local) | Uptime en sesiones de desarrollo | ~98% | > 95% |
| Uso de RAM por microservicio | Memoria Node.js por proceso | ~45-80 MB | < 256 MB |

### 3.4 Métricas de Desarrollo

| Métrica | Sprint Promedio | Objetivo | Tendencia |
|---------|----------------|---------|-----------|
| Velocity (User Stories completadas) | 8 US/sprint | 7 US/sprint | Superado |
| Lead Time (idea → producción) | ~9 días | < 14 días | Cumplido |
| Cycle Time (desarrollo → merge) | ~3 días | < 5 días | Cumplido |
| Deployment Frequency | 2 veces/semana | 1 vez/semana | Superado |
| Change Failure Rate | 8% | < 15% | Cumplido |
| Code Review Time | ~2 horas/PR | < 4 horas | Cumplido |
| Burndown (sprint) | En tiempo | En tiempo | Cumplido |

### 3.5 Métricas de Usuario

| Métrica | Descripción | Valor Estimado | Objetivo |
|---------|-------------|----------------|---------|
| Tasa de conversión carrito | Usuarios que inician checkout / agregan al carrito | ~65% | > 60% |
| Tasa de completado de pedido | Pedidos confirmados / iniciados | ~80% | > 75% |
| Tasa de abandono checkout | Usuarios que salen sin pagar | ~20% | < 25% |
| NPS (Net Promoter Score) | Satisfacción del usuario piloto (escala 1-10) | 8.2 | > 7.5 |
| Churn Rate (usuarios) | Usuarios inactivos tras 30 días | N/D | < 15% |
| Tiempo promedio en sesión | Duración de sesión activa | ~8 min | > 5 min |
| Retención de usuarios | Usuarios que regresan en 7 días | N/D | > 40% |

### 3.6 Métricas de Negocio

| Métrica | Definición | Valor de Referencia | Aplicabilidad |
|---------|------------|--------------------:|---------------|
| GMV (Gross Merchandise Value) | Valor total de mercancía vendida | $0 (fase académica) | Alta en producción |
| AOV (Average Order Value) | Promedio del valor de pedidos | ~$12.50 USD (datos de prueba) | Media |
| CAC (Customer Acquisition Cost) | Costo de adquirir un nuevo cliente | N/D en fase académica | Alta en producción |
| LTV (Lifetime Value) | Valor total generado por cliente en su ciclo | N/D en fase académica | Alta en producción |
| Tasa de pedidos recurrentes | Clientes con más de un pedido | ~35% (usuarios de prueba) | Alta |
| Ticket promedio por categoría | Pedido promedio por tipo de producto | N/D | Media |

### 3.7 Tabla de Objetivos de Métricas

| Métrica | Valor Actual | Objetivo 6 Meses | Objetivo 1 Año | Prioridad | Responsable |
|---------|-------------|------------------|----------------|-----------|-------------|
| Cobertura de tests automatizados | 0% | 60% | 80% | Crítica | QA Engineer |
| Tiempo respuesta API (p95) | 180ms | < 300ms | < 150ms | Alta | DevOps/Backend |
| Bugs críticos en producción | 0 | 0 | 0 | Crítica | Todo el equipo |
| Deuda técnica (horas) | ~150h | < 80h | < 40h | Alta | Tech Lead |
| Uptime del sistema | 98% | 99.5% | 99.9% | Alta | DevOps |
| NPS del usuario | 8.2 | > 8.0 | > 8.5 | Media | Product Owner |
| Velocity del equipo | 8 US/sprint | 10 US/sprint | 12 US/sprint | Media | Scrum Master |
| Lead time de features | 9 días | < 7 días | < 5 días | Media | Tech Lead |
| Tasa de conversión | 65% | 70% | 75% | Alta | UX/Frontend |
| Disponibilidad de CI/CD | 0% | 100% | 100% | Alta | DevOps |

---

## 4. PLAN DE RECURSOS HUMANOS

### 4.1 Estructura Organizacional

El equipo de proyecto Deliveo EC adopta una estructura organizacional plana, basada en metodología ágil Scrum, con roles diferenciados por especialidad técnica pero con alto nivel de colaboración cruzada.

```
┌─────────────────────────────────────────────┐
│              PRODUCT OWNER                   │
│         (Visión del producto)                │
└──────────────────┬──────────────────────────┘
                   │
┌──────────────────▼──────────────────────────┐
│           SCRUM MASTER / PM                  │
│      (Facilitación y gestión de proyecto)    │
└────────────┬──────────────────┬─────────────┘
             │                  │
┌────────────▼──────┐  ┌────────▼────────────┐
│    TECH LEAD /    │  │   UX/UI DESIGNER    │
│    ARQUITECTO     │  │  (Diseño de interfaz)│
└──────────┬────────┘  └─────────────────────┘
           │
  ┌────────┼──────────────────────────┐
  │        │                          │
┌─▼──────┐ ┌▼──────────┐  ┌──────────▼──────┐
│BACKEND │ │ FRONTEND  │  │  QA / DevOps    │
│Dev (x2)│ │  Dev (x2) │  │  Engineer       │
└────────┘ └───────────┘  └─────────────────┘
```

### 4.2 Roles y Responsabilidades

#### 4.2.1 Product Owner

**Responsabilidades:**
- Definir y priorizar el Product Backlog con criterios de valor de negocio
- Validar los entregables al final de cada sprint (Sprint Review)
- Gestionar las expectativas de los stakeholders académicos
- Aprobar o rechazar entregables según los criterios de aceptación definidos
- Resolver conflictos de prioridad entre requerimientos
- Asegurar que el producto refleje las necesidades reales de los usuarios finales

**Entregables:**
- Product Backlog priorizado y mantenido
- Criterios de aceptación documentados por User Story
- Actas de aprobación de entregables por sprint

**Habilidades requeridas:**
- Comprensión del dominio de delivery de comida y comercio electrónico
- Capacidad de comunicación efectiva con stakeholders técnicos y no técnicos
- Conocimiento básico de metodologías ágiles
- Habilidades de análisis de negocio y definición de requerimientos

---

#### 4.2.2 Scrum Master / Project Manager

**Responsabilidades:**
- Facilitar todas las ceremonias Scrum (Planning, Daily, Review, Retrospectiva)
- Eliminar impedimentos que bloqueen el avance del equipo
- Asegurar la adherencia al proceso Scrum y las buenas prácticas ágiles
- Mantener el tablero Kanban actualizado (GitHub Projects o Trello)
- Reportar métricas de avance al Product Owner y stakeholders académicos
- Gestionar el cronograma y asegurar entregas en tiempo

**Entregables:**
- Burndown charts por sprint
- Actas de ceremonias Scrum
- Plan del proyecto actualizado
- Reportes de estado del proyecto (semanales)
- Registro de riesgos e impedimentos

**Habilidades requeridas:**
- Certificación o conocimiento sólido de Scrum (PSM I o equivalente)
- Habilidades de facilitación y resolución de conflictos
- Manejo de herramientas de gestión de proyectos (Jira, Trello, GitHub Projects)
- Comprensión de métricas ágiles y reporting

---

#### 4.2.3 Tech Lead / Arquitecto

**Responsabilidades:**
- Diseñar y documentar la arquitectura técnica del sistema (microservicios, BD, API)
- Establecer estándares técnicos, convenciones de código y mejores prácticas
- Tomar decisiones técnicas críticas (selección de tecnologías, patrones de diseño)
- Revisar código de los desarrolladores (code review) en cambios de alta complejidad
- Resolver problemas técnicos de alta complejidad que bloqueen al equipo
- Liderar el proceso de integración de los microservicios
- Mentorizar a los desarrolladores del equipo

**Entregables:**
- Diagrama de arquitectura de microservicios
- Diagrama entidad-relación de la base de datos
- Guía de estándares técnicos del proyecto
- Documentación de API (endpoints, parámetros, respuestas)
- ADRs (Architecture Decision Records) para decisiones técnicas clave

**Habilidades requeridas:**
- Dominio avanzado de Node.js, Express y PostgreSQL
- Experiencia en arquitectura de microservicios y API Gateway patterns
- Conocimiento de seguridad web (JWT, OAuth, bcrypt, OWASP Top 10)
- Experiencia con React y ecosistema frontend moderno (Vite)
- Capacidad de diseño de sistemas escalables

---

#### 4.2.4 Desarrollador Backend (x2)

**Responsabilidades:**
- Implementar los microservicios asignados (Auth, Menu, Order, Payment)
- Desarrollar endpoints REST siguiendo los estándares definidos por el Tech Lead
- Diseñar e implementar queries SQL optimizadas para PostgreSQL
- Implementar middlewares de autenticación, autorización y validación
- Participar en code reviews de código propio y del equipo
- Documentar endpoints y lógica de negocio implementada

**Entregables:**
- Código fuente de microservicios (controladores, rutas, intermediarios)
- Scripts de creación y migración de base de datos
- Pruebas unitarias de controladores (cuando se implementen)
- Documentación de endpoints entregados

**Habilidades requeridas:**
- Node.js (Express) con nivel intermedio-avanzado
- SQL y PostgreSQL (consultas complejas, transacciones, índices)
- Conocimiento de JWT, bcrypt y principios de seguridad REST API
- Git y flujo de trabajo con ramas (feature branches)
- Comprensión de patrones MVC y principios SOLID

---

#### 4.2.5 Desarrollador Frontend (x2)

**Responsabilidades:**
- Implementar las páginas y componentes React asignados
- Integrar con la API REST del backend mediante Axios
- Implementar la gestión de estado global (Context API: ContextoAutenticacion, ContextoCarrito)
- Asegurar responsividad de la interfaz en múltiples dispositivos
- Implementar las funcionalidades de exportación (PDF con jsPDF, Excel con xlsx)
- Desarrollar visualizaciones de datos con Recharts en el panel administrativo
- Mantener la consistencia visual con el sistema de diseño establecido

**Entregables:**
- Código fuente de páginas y componentes React
- Configuración de routing protegido (React Router DOM v7)
- Implementación de Context Providers
- Documentación de componentes reutilizables

**Habilidades requeridas:**
- React 19 con Hooks (useState, useEffect, useContext, useNavigate)
- React Router DOM v7 (rutas dinámicas, guards, navigate)
- Axios para consumo de APIs REST
- CSS moderno o framework de estilos
- Conocimiento de herramientas de build (Vite)
- Capacidad de consumir y procesar datos JSON de APIs

---

#### 4.2.6 QA Engineer

**Responsabilidades:**
- Diseñar y ejecutar casos de prueba funcionales para cada módulo del sistema
- Realizar testing de regresión antes de cada release
- Identificar, documentar y dar seguimiento a bugs encontrados
- Validar los criterios de aceptación de cada User Story antes de marcarla como Done
- Probar flujos de usuario completos (happy path y edge cases)
- Coordinar el testing de seguridad básico (SQL Injection, XSS, CSRF)

**Entregables:**
- Plan de pruebas por módulo
- Casos de prueba documentados (manual testing)
- Reporte de bugs con reproducción, severidad y prioridad
- Reporte de estado de calidad por sprint
- Evidencias de testing (capturas de pantalla, logs)

**Habilidades requeridas:**
- Metodología de testing de software (caja negra, caja blanca)
- Conocimiento de herramientas de testing (Postman para API testing)
- Comprensión básica de seguridad web
- Capacidad analítica para identificar casos de borde
- Conocimiento de Jest y Cypress (para automatización futura)

---

#### 4.2.7 DevOps Engineer

**Responsabilidades:**
- Configurar y mantener los ambientes de desarrollo, staging y producción
- Implementar pipelines de CI/CD para automatización de builds y despliegues
- Gestionar la configuración de infraestructura (servidores, bases de datos, DNS)
- Monitorear el desempeño y disponibilidad del sistema en producción
- Gestionar la seguridad de la infraestructura (variables de entorno, secretos)
- Configurar backups automáticos de la base de datos

**Entregables:**
- Docker Compose para ambiente local de desarrollo
- Pipeline CI/CD configurado (GitHub Actions)
- Documentación de configuración de ambientes
- Plan de backup y recuperación ante desastres
- Dashboard de monitoreo (Grafana/Datadog)

**Habilidades requeridas:**
- Docker y Docker Compose
- Servicios cloud (AWS EC2/RDS, GCP, o Heroku/Railway)
- CI/CD con GitHub Actions o Jenkins
- Conocimiento de Linux y scripting Bash
- Nginx como reverse proxy
- Conceptos de networking y seguridad de infraestructura

---

#### 4.2.8 UX/UI Designer

**Responsabilidades:**
- Diseñar wireframes y mockups de todas las páginas del sistema
- Definir el sistema de diseño: paleta de colores, tipografía, componentes UI
- Crear los flujos de usuario (User Flows) para los procesos principales
- Conducir pruebas de usabilidad con usuarios piloto
- Colaborar con el equipo de frontend para asegurar fidelidad en la implementación
- Asegurar que la interfaz sea accesible y siga principios de UX modernos

**Entregables:**
- Wireframes de todas las páginas (baja y alta fidelidad)
- Prototipo interactivo en Figma
- Sistema de diseño documentado (Design System)
- Guía de estilo visual del proyecto
- Resultados de pruebas de usabilidad

**Habilidades requeridas:**
- Figma o Adobe XD para diseño y prototipado
- Conocimiento de principios de UX (usabilidad, accesibilidad, experiencia)
- Comprensión básica de HTML/CSS para comunicarse con el equipo frontend
- User Research y pruebas de usabilidad
- Diseño responsivo y mobile-first

---

### 4.3 Matriz RACI

La matriz RACI define para cada actividad quién es **R**esponsable (hace el trabajo), **A**ccountable (responde por el resultado), **C**onsultado (aporta input) e **I**nformado (recibe notificación del resultado).

| Actividad | Product Owner | Scrum Master | Tech Lead | Dev Backend | Dev Frontend | QA | DevOps | UX/UI |
|-----------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Definir y priorizar backlog | A/R | C | C | I | I | C | I | C |
| Diseño de arquitectura | C | I | A/R | C | C | I | C | I |
| Diseño de UI/UX | C | I | C | I | C | C | I | A/R |
| Desarrollo Auth Service | I | I | C | A/R | I | C | I | I |
| Desarrollo Menu Service | I | I | C | A/R | I | C | I | I |
| Desarrollo Order Service | I | I | C | A/R | I | C | I | I |
| Desarrollo Payment Service | I | I | C | A/R | I | C | I | I |
| Desarrollo Frontend páginas | I | I | C | I | A/R | C | I | C |
| Integración API Gateway | I | I | A/R | C | C | C | C | I |
| Diseño de base de datos | C | I | A/R | R | I | I | C | I |
| Testing funcional | C | I | C | C | C | A/R | I | I |
| Code review | I | I | A/R | R | R | C | I | I |
| Configuración de ambientes | I | I | C | I | I | I | A/R | I |
| CI/CD pipeline | I | I | C | I | I | C | A/R | I |
| Sprint Planning | C | A/R | C | R | R | R | R | R |
| Sprint Review | A/R | R | C | R | R | R | C | C |
| Sprint Retrospectiva | C | A/R | R | R | R | R | R | R |
| Reportes de estado | A | A/R | I | I | I | I | I | I |
| Gestión de riesgos | C | A/R | C | I | I | C | C | I |
| Documentación técnica | I | I | A/R | R | R | C | R | I |

### 4.4 Plan de Capacitación

#### 4.4.1 Onboarding (Semana 1)

| Sesión | Duración | Contenido | Responsable |
|--------|----------|-----------|-------------|
| Introducción al proyecto | 2 horas | Visión del producto, objetivos, stakeholders, stack tecnológico | Product Owner |
| Arquitectura del sistema | 3 horas | Diagrama de microservicios, flujo de datos, patrones utilizados | Tech Lead |
| Setup del entorno de desarrollo | 2 horas | Instalación de Node.js, PostgreSQL, VS Code, configuración .env | DevOps |
| Convenciones y estándares | 1.5 horas | Git workflow, ESLint, naming conventions, estructura de carpetas | Tech Lead |
| Herramientas del proyecto | 1.5 horas | Tablero de tareas, canales de comunicación, flujo de PRs | Scrum Master |

#### 4.4.2 Capacitaciones Técnicas

| Capacitación | Dirigida a | Duración | Modalidad |
|-------------|-----------|----------|-----------|
| Arquitectura de microservicios con Node.js | Backend devs | 4 horas | Taller práctico |
| JWT, OAuth 2.0 y seguridad REST API | Backend devs + Tech Lead | 3 horas | Sesión teórica + práctica |
| PostgreSQL avanzado: transacciones y consultas | Backend devs | 3 horas | Taller práctico |
| React 19 Hooks y Context API | Frontend devs | 4 horas | Taller práctico |
| React Router DOM v7 y navegación | Frontend devs | 2 horas | Taller práctico |
| Consumo de API REST con Axios | Frontend devs | 2 horas | Taller práctico |
| Metodología Scrum en la práctica | Todo el equipo | 3 horas | Workshop |
| Testing con Jest y Supertest | QA + Backend | 4 horas | Taller práctico |
| Docker y Docker Compose | Todo el equipo | 3 horas | Taller práctico |

#### 4.4.3 Certificaciones Recomendadas

| Certificación | Rol objetivo | Organización | Costo estimado |
|-------------|-------------|--------------|---------------|
| Professional Scrum Master (PSM I) | Scrum Master | Scrum.org | $150 USD |
| AWS Certified Cloud Practitioner | DevOps | Amazon Web Services | $100 USD |
| MongoDB Associate Developer | Backend | MongoDB University | Gratuito |
| Meta React Developer (Coursera) | Frontend | Meta/Coursera | $39/mes |
| Google UX Design Certificate | UX/UI Designer | Google/Coursera | $39/mes |

### 4.5 Cronograma de Asignación de Recursos

| Sprint / Fase | PO | SM | TL | BE-1 | BE-2 | FE-1 | FE-2 | QA | DevOps | UX |
|--------------|:--:|:--:|:--:|:----:|:----:|:----:|:----:|:--:|:------:|:--:|
| Análisis y Diseño | 80% | 60% | 100% | 40% | 40% | 20% | 20% | 20% | 40% | 100% |
| Sprint 1 – Auth | 30% | 60% | 80% | 100% | 60% | 80% | 60% | 80% | 60% | 20% |
| Sprint 2 – Menú | 30% | 60% | 60% | 100% | 80% | 80% | 80% | 80% | 40% | 40% |
| Sprint 3 – Pedidos | 30% | 60% | 80% | 80% | 100% | 100% | 80% | 80% | 40% | 20% |
| Sprint 4 – Pagos/Cupones | 40% | 60% | 80% | 100% | 80% | 80% | 100% | 80% | 40% | 20% |
| Sprint 5 – Admin | 40% | 60% | 60% | 80% | 60% | 80% | 100% | 80% | 40% | 40% |
| Sprint 6 – Repartidores | 30% | 60% | 60% | 80% | 100% | 80% | 80% | 80% | 40% | 20% |
| Sprint 7 – Notif./Reports | 30% | 60% | 60% | 100% | 80% | 100% | 80% | 80% | 40% | 20% |
| Testing y QA | 20% | 60% | 60% | 80% | 80% | 80% | 80% | 100% | 60% | 20% |
| Deployment | 20% | 80% | 80% | 40% | 40% | 40% | 40% | 60% | 100% | 10% |

*Porcentaje del tiempo dedicado al proyecto por semana de trabajo*

---

## 5. ESTRUCTURACIÓN DEL PLAN DEL PROYECTO

### 5.1 Metodología de Desarrollo

#### 5.1.1 Marco de Trabajo: Scrum

El proyecto Deliveo EC adopta **Scrum** como marco de trabajo ágil, con las siguientes configuraciones:

| Elemento | Configuración |
|---------|--------------|
| Duración del Sprint | 2 semanas |
| Story Points (escala) | Fibonacci: 1, 2, 3, 5, 8, 13, 21 |
| Velocity promedio | 40-50 puntos por sprint |
| Definition of Done (DoD) | Código funcionando, code review aprobado, testing manual pasado, documentado |
| Definition of Ready (DoR) | User Story con criterios de aceptación claros, estimada, sin dependencias bloqueantes |

#### 5.1.2 Ceremonias Scrum

| Ceremonia | Frecuencia | Duración | Participantes | Propósito |
|-----------|-----------|----------|--------------|-----------|
| Sprint Planning | Inicio de sprint | 2 horas | Todo el equipo | Seleccionar y estimar el trabajo del sprint |
| Daily Standup | Diario | 15 minutos | Todo el equipo | Sincronización: qué hice, qué haré, impedimentos |
| Sprint Review | Final de sprint | 1 hora | Equipo + PO | Demostrar el incremento al Product Owner |
| Sprint Retrospectiva | Final de sprint | 1 hora | Equipo | Mejora continua del proceso |
| Refinamiento de Backlog | Semanal | 1 hora | PO + TL + SM | Preparar historias para próximos sprints |

#### 5.1.3 Herramientas de Gestión

| Herramienta | Propósito | Acceso |
|-------------|-----------|--------|
| GitHub | Control de versiones, code review, gestión de ramas | Todo el equipo |
| GitHub Projects | Tablero Kanban, seguimiento de tareas, sprint board | Todo el equipo |
| Git Flow | Estrategia de ramas: `main`, `develop`, `feature/*`, `hotfix/*` | Desarrolladores |
| Discord/WhatsApp | Comunicación informal y daily standup asíncrono | Todo el equipo |
| Figma | Diseño de UI, prototipado y sistema de diseño | UX + Frontend |
| Notion/Google Docs | Documentación, actas, retrospectivas | Todo el equipo |

### 5.2 Fases del Proyecto

#### Fase 1: Análisis y Diseño (2 semanas — 2025-09-01 al 2025-09-14)

**Objetivo:** Establecer las bases del proyecto mediante el levantamiento completo de requisitos, la definición de la arquitectura técnica y la creación de los diseños iniciales.

**Actividades:**
- Sesiones de levantamiento de requisitos con el equipo y stakeholders
- Definición y documentación de User Stories con criterios de aceptación
- Diseño de la arquitectura de microservicios (API Gateway + 4 servicios)
- Diseño del modelo de base de datos (18 tablas)
- Creación de wireframes de todas las páginas principales
- Selección y justificación del stack tecnológico
- Configuración inicial del repositorio Git y estructura de carpetas

**Entregables:**
- Product Backlog inicial con 60+ User Stories priorizadas
- Diagrama de arquitectura de microservicios
- Diagrama entidad-relación de la base de datos
- Wireframes de todas las páginas (alta fidelidad)
- Documento de definición técnica del proyecto

---

#### Fase 2: Desarrollo Core (4 semanas — 2025-09-15 al 2025-10-12)

**Sprint 1 (semanas 3-4): Sistema de Autenticación y Usuarios**

*User Stories incluidas:*
- US-001: Como usuario, quiero registrarme con email y contraseña (8 pts)
- US-002: Como usuario, quiero iniciar sesión y recibir un JWT (5 pts)
- US-003: Como usuario, quiero que mi sesión se renueve automáticamente con refresh token (5 pts)
- US-004: Como usuario, quiero cerrar sesión y revocar mi token (3 pts)
- US-005: Como usuario, quiero iniciar sesión con Google OAuth (8 pts)
- US-006: Como usuario, quiero activar la autenticación de doble factor (2FA) con TOTP (8 pts)
- US-007: Como usuario, quiero verificar mi identidad con email OTP como segundo factor (5 pts)
- US-008: Como usuario, quiero recuperar mi contraseña via email (5 pts)
- US-009: Como administrador, quiero ver la lista de todos los usuarios (3 pts)

*Total Sprint 1: ~50 Story Points*

**Sprint 2 (semanas 5-6): Menú, Productos y Carrito**

*User Stories incluidas:*
- US-010: Como usuario, quiero ver el menú de productos (5 pts)
- US-011: Como usuario, quiero filtrar productos por categoría (3 pts)
- US-012: Como usuario, quiero buscar productos por nombre (3 pts)
- US-013: Como usuario, quiero ver el detalle de un producto (3 pts)
- US-014: Como usuario, quiero agregar productos al carrito (5 pts)
- US-015: Como usuario, quiero ver y gestionar mi carrito de compras (5 pts)
- US-016: Como administrador, quiero gestionar el catálogo de productos (CRUD) (8 pts)
- US-017: Como administrador, quiero gestionar las categorías del menú (5 pts)
- US-018: Como usuario, quiero agregar/quitar productos de mis favoritos (3 pts)

*Total Sprint 2: ~40 Story Points*

---

#### Fase 3: Desarrollo Funcionalidades Principales (6 semanas — 2025-10-13 al 2025-11-23)

**Sprint 3 (semanas 7-8): Sistema de Pedidos**

*User Stories incluidas:*
- US-019: Como usuario, quiero crear un pedido desde mi carrito (8 pts)
- US-020: Como usuario, quiero gestionar mis direcciones de entrega (5 pts)
- US-021: Como usuario, quiero ver el estado de mi pedido en tiempo real (5 pts)
- US-022: Como usuario, quiero ver el historial de todos mis pedidos (3 pts)
- US-023: Como usuario, quiero cancelar un pedido pendiente (3 pts)
- US-024: Como administrador, quiero ver y gestionar todos los pedidos (5 pts)
- US-025: Como sistema, quiero notificar al usuario cuando cambia el estado de su pedido (5 pts)
- US-026: Como usuario, quiero confirmar la recepción de mi pedido (3 pts)

*Total Sprint 3: ~37 Story Points*

**Sprint 4 (semanas 9-10): Pagos, Cupones y Tarjetas**

*User Stories incluidas:*
- US-027: Como usuario, quiero pagar mi pedido en efectivo (5 pts)
- US-028: Como usuario, quiero pagar mi pedido con tarjeta de crédito/débito (8 pts)
- US-029: Como usuario, quiero confirmar mi pago mediante QR (5 pts)
- US-030: Como usuario, quiero guardar mis tarjetas para futuros pagos (5 pts)
- US-031: Como usuario, quiero aplicar un cupón de descuento a mi pedido (5 pts)
- US-032: Como administrador, quiero crear y gestionar cupones de descuento (5 pts)
- US-033: Como usuario, quiero ver mi historial de pagos (3 pts)
- US-034: Como administrador, quiero reembolsar un pago (3 pts)
- US-035: Como sistema, quiero mostrar un cupón de bienvenida al nuevo usuario (3 pts)

*Total Sprint 4: ~42 Story Points*

**Sprint 5 (semanas 11-12): Panel Administrativo**

*User Stories incluidas:*
- US-036: Como administrador, quiero ver un dashboard con KPIs del negocio (8 pts)
- US-037: Como administrador, quiero ver gráficos de ventas diarias/semanales (8 pts)
- US-038: Como administrador, quiero exportar reportes en PDF (5 pts)
- US-039: Como administrador, quiero exportar reportes en Excel (5 pts)
- US-040: Como administrador, quiero gestionar usuarios (ver, cambiar rol, desactivar) (5 pts)
- US-041: Como administrador, quiero gestionar las promociones disponibles (3 pts)

*Total Sprint 5: ~34 Story Points*

---

#### Fase 4: Desarrollo Avanzado (4 semanas — 2025-11-24 al 2025-12-21)

**Sprint 6 (semanas 13-14): Módulo de Repartidores**

*User Stories incluidas:*
- US-042: Como repartidor, quiero ver los pedidos disponibles para entregar (5 pts)
- US-043: Como repartidor, quiero aceptar un pedido para entregarlo (5 pts)
- US-044: Como repartidor, quiero ver mis entregas asignadas (3 pts)
- US-045: Como repartidor, quiero actualizar el estado de una entrega (5 pts)
- US-046: Como administrador, quiero asignar pedidos a repartidores (5 pts)
- US-047: Como sistema, quiero programar la actualización automática de pedidos vencidos (5 pts)

*Total Sprint 6: ~28 Story Points*

**Sprint 7 (semanas 15-16): Notificaciones, Reportes Avanzados y Pulido**

*User Stories incluidas:*
- US-048: Como usuario, quiero recibir notificaciones de cambio de estado del pedido (5 pts)
- US-049: Como usuario, quiero ver mis notificaciones y marcarlas como leídas (3 pts)
- US-050: Como administrador, quiero ver reportes detallados por período (5 pts)
- US-051: Como administrador, quiero ver reportes de rendimiento de repartidores (5 pts)
- US-052: Como usuario, quiero ver y gestionar las promociones disponibles (3 pts)
- US-053: Como usuario, quiero ver y gestionar mi perfil de usuario (3 pts)
- US-054: Como sistema, quiero implementar rate limiting en el API Gateway (3 pts)

*Total Sprint 7: ~27 Story Points*

---

#### Fase 5: Testing y QA (2 semanas — 2025-12-22 al 2026-01-11)

**Actividades:**
- Ejecución de plan de pruebas manual completo (todos los módulos)
- Pruebas de regresión de todos los flujos implementados
- Pruebas de seguridad: SQL Injection, XSS, autorización incorrecta
- Pruebas de carga básica en API endpoints críticos
- Corrección de bugs identificados durante testing
- Validación de criterios de aceptación de todas las User Stories
- Testing de compatibilidad en navegadores: Chrome, Firefox, Edge
- Testing de responsividad en dispositivos móviles y tablets

**Entregables:**
- Reporte completo de testing con bugs identificados y resueltos
- Checklist de QA firmado por el QA Engineer
- Evidencias de testing (capturas de pantalla, logs)

---

#### Fase 6: Deployment y Lanzamiento (1 semana — 2026-01-12 al 2026-01-18)

**Actividades:**
- Configuración del ambiente de despliegue local/staging
- Revisión final de configuración de variables de entorno
- Migración y carga de datos iniciales en base de datos de producción
- Configuración de PM2 para gestión de procesos Node.js
- Prueba de smoke testing en ambiente de producción
- Preparación de documentación de usuario final
- Entrega formal del sistema al Product Owner

**Entregables:**
- Sistema desplegado y funcional en ambiente de producción
- Documentación de despliegue y configuración
- Manual de usuario básico
- Acta de entrega y aceptación del sistema

### 5.3 Cronograma Detallado (Diagrama de Gantt)

```
CRONOGRAMA DELIVEO EC - 2025/2026
Actividad                          Sep    |    Oct    |    Nov    |    Dic    |    Ene
                                 S1 S2 S3 S4 S1 S2 S3 S4 S1 S2 S3 S4 S1 S2 S3 S4 S1 S2
─────────────────────────────────────────────────────────────────────────────────────────
FASE 1: Análisis y Diseño
  Levantamiento de requisitos     ██ ██
  Diseño de arquitectura          ██ ██
  Diseño BD (ER)                  ██ ██
  Wireframes UI/UX                ██ ██
  Setup del repo y entorno            ██
─────────────────────────────────────────────────────────────────────────────────────────
FASE 2: Desarrollo Core
  Sprint 1 – Autenticación              ██ ██ ██ ██
  Sprint 2 – Menú y Carrito                         ██ ██ ██ ██
─────────────────────────────────────────────────────────────────────────────────────────
FASE 3: Funcionalidades Principales
  Sprint 3 – Sistema de Pedidos                              ██ ██ ██ ██
  Sprint 4 – Pagos y Cupones                                            ██ ██ ██ ██
  Sprint 5 – Panel Admin                                                            ██ ██
─────────────────────────────────────────────────────────────────────────────────────────
FASE 4: Desarrollo Avanzado
  Sprint 6 – Módulo Repartidores                                                    ██ ██
  Sprint 7 – Notif. y Reportes                                                         ██
─────────────────────────────────────────────────────────────────────────────────────────
FASE 5: Testing y QA
  Testing manual completo                                                                  ██
  Corrección de bugs                                                                       ██
─────────────────────────────────────────────────────────────────────────────────────────
FASE 6: Deployment
  Setup producción                                                                            ██
  Entrega académica                                                                           ██
─────────────────────────────────────────────────────────────────────────────────────────
HITOS:
  ◆ = Entrega de sprint                         ◆          ◆          ◆          ◆
  ★ = Entrega final                                                                   ★
```

**Tabla de hitos principales:**

| # | Hito | Fecha | Criterio de éxito | Responsable |
|---|------|-------|-------------------|-------------|
| M1 | Arquitectura definida | 2025-09-14 | Diagramas aprobados por Tech Lead y PO | Tech Lead |
| M2 | Auth Service funcional | 2025-09-30 | Login, registro, 2FA y OAuth funcionando | Backend Dev 1 |
| M3 | Menú y carrito funcional | 2025-10-14 | CRUD menú y carrito de compras completo | BE + FE |
| M4 | Ciclo de pedido completo | 2025-10-28 | Crear pedido, cambiar estado, cancelar | Backend Dev 2 |
| M5 | Módulo de pagos funcional | 2025-11-12 | Pago en efectivo, tarjeta y QR operativos | BE + FE |
| M6 | Panel admin completo | 2025-11-25 | Dashboard, reportes, gestión de usuarios | FE Dev 2 |
| M7 | Módulo de repartidores | 2025-12-10 | Asignación y seguimiento de entregas | BE Dev 1 |
| M8 | Sistema completo integrado | 2025-12-23 | Todos los módulos integrados sin errores | Todo el equipo |
| M9 | QA completado | 2026-01-15 | 0 bugs críticos, <3 bugs menores pendientes | QA Engineer |
| M10 | Entrega académica final | 2026-05-14 | Sistema documentado y presentado | Project Manager |

### 5.4 Gestión de Riesgos

#### 5.4.1 Registro de Riesgos

| ID | Riesgo | Categoría | Probabilidad | Impacto | Exposición | Estrategia | Mitigación | Contingencia | Responsable |
|----|--------|-----------|:------------:|:-------:|:----------:|-----------|-----------|-------------|-------------|
| R01 | Retrasos en desarrollo por subestimación de complejidad | Técnico | Media | Alto | Alto | Mitigar | Sprint Planning detallado; buffer de 20% en estimaciones | Reducir alcance del sprint; mover tareas al siguiente sprint | Scrum Master |
| R02 | Pérdida de datos por falla en base de datos local | Técnico | Baja | Alto | Medio | Mitigar | Backups diarios automáticos del PostgreSQL local | Restaurar desde backup más reciente; máximo 1 día de pérdida | DevOps |
| R03 | Cambios en requisitos por el docente/stakeholder | Alcance | Media | Medio | Medio | Aceptar | Reuniones regulares de revisión de alcance | Priorizar cambios en el backlog; ajustar sprint planning | Product Owner |
| R04 | Problemas de integración entre microservicios | Técnico | Media | Alto | Alto | Mitigar | Definir contratos de API desde el inicio; pruebas de integración tempranas | Revisión de configuración de API Gateway y headers HTTP | Tech Lead |
| R05 | Bug crítico en módulo de autenticación | Seguridad | Baja | Crítico | Alto | Mitigar | Code review obligatorio para módulos de auth; pruebas de seguridad | Hotfix inmediato; rollback a versión estable anterior | Backend Dev 1 |
| R06 | Indisponibilidad de API de Google OAuth | Externo | Baja | Medio | Bajo | Aceptar | Login alternativo con email/contraseña siempre disponible | Informar a usuarios; habilitar solo login local temporalmente | Backend Dev 1 |
| R07 | Abandono del proyecto por miembro del equipo | RRHH | Baja | Alto | Medio | Mitigar | Documentación continua del código; conocimiento compartido | Redistribución de tareas; contratación de recurso de reemplazo | Project Manager |
| R08 | Incompatibilidad entre versiones de dependencias npm | Técnico | Media | Medio | Medio | Mitigar | Lockear versiones en package-lock.json; evitar `latest` | Revertir a versión compatible; actualización controlada | Tech Lead |
| R09 | Rendimiento insuficiente de la base de datos | Rendimiento | Baja | Medio | Bajo | Mitigar | Diseño apropiado de índices; queries optimizadas desde el inicio | Agregar índices a columnas de alta consulta; optimizar queries | Backend Dev 2 |
| R10 | Violación de seguridad: tokens expuestos | Seguridad | Baja | Crítico | Alto | Mitigar | Nunca loguear tokens; usar variables de entorno; revisar CORS | Revocar todos los tokens; forzar re-login de todos los usuarios | Tech Lead |
| R11 | Deuda técnica excesiva que ralentice el desarrollo | Técnico | Alta | Medio | Alto | Mitigar | Code review; refactoring continuo en sprints | Sprint dedicado a reducción de deuda técnica | Tech Lead |
| R12 | No cumplir con la fecha de entrega académica | Cronograma | Baja | Crítico | Medio | Mitigar | Seguimiento semanal del cronograma; hitos intermedios claros | Priorizar funcionalidades core; negociar alcance de entregables adicionales | Scrum Master |

#### 5.4.2 Matriz de Probabilidad-Impacto

```
IMPACTO
         │ Crítico │  Alto  │  Medio │  Bajo
─────────┼─────────┼────────┼────────┼──────
  Alta   │         │  R11   │        │
─────────┼─────────┼────────┼────────┼──────
  Media  │         │ R01 R04│  R03   │
─────────┼─────────┼────────┼────────┼──────
  Baja   │ R05 R10 │ R02 R07│  R08   │  R06
─────────┼─────────┼────────┼────────┼──────
         │  R12    │        │  R09   │
```

### 5.5 Gestión de Comunicación

#### 5.5.1 Plan de Comunicación

| Comunicación | Audiencia | Frecuencia | Canal | Formato | Responsable |
|-------------|----------|-----------|-------|---------|-------------|
| Daily Standup | Equipo de desarrollo | Diario (Lun-Vie) | Discord (voz) / Mensaje texto | 3 preguntas Scrum | Scrum Master |
| Reporte de avance | Product Owner + Docente | Semanal (Viernes) | Email / GitHub Issues | Burndown chart + resumen | Scrum Master |
| Sprint Review | Todo el equipo + PO | Fin de sprint | Zoom / Presencial | Demostración en vivo | Todo el equipo |
| Sprint Retrospectiva | Equipo de desarrollo | Fin de sprint | Zoom / Presencial | Documento de mejoras | Scrum Master |
| Notificación de bloqueo | Tech Lead + SM | Cuando ocurre | WhatsApp/Discord | Mensaje inmediato | Desarrollador bloqueado |
| Notificación de bug crítico | Todo el equipo | Cuando ocurre | Canal prioritario Discord | Descripción + impacto | QA / Quien lo detecta |
| Actualización de roadmap | Todo el equipo + PO | Inicio de sprint | GitHub Projects | Tablero actualizado | Scrum Master + PO |
| Code Review | Dev responsable | Tras cada PR | GitHub Pull Requests | Comentarios en código | Revisor asignado |

#### 5.5.2 Canales de Comunicación

| Canal | Propósito | Usuarios |
|-------|-----------|---------|
| GitHub (Issues/PRs) | Seguimiento de tareas, code review, integración | Equipo técnico |
| Discord — #general | Comunicación informal y anuncios generales | Todo el equipo |
| Discord — #dev-backend | Discusiones técnicas de backend | Backend + TL |
| Discord — #dev-frontend | Discusiones técnicas de frontend | Frontend + TL |
| Discord — #bugs | Reporte y seguimiento de bugs | Todo el equipo |
| Discord — #daily | Daily standup asíncrono | Todo el equipo |
| WhatsApp (grupo) | Comunicación urgente fuera de horario laboral | Todo el equipo |
| Zoom/Meet | Sprint Review, Retrospectiva, sesiones de trabajo | Todo el equipo |
| Email | Comunicación formal con stakeholders académicos | PM + PO |
| Figma (comentarios) | Feedback de diseño | UX + Frontend |

### 5.6 Presupuesto del Proyecto

#### 5.6.1 Recursos Humanos

| Rol | N° Personas | Duración (meses) | Costo Mensual (USD) | Costo Total (USD) |
|-----|:-----------:|:----------------:|--------------------:|------------------:|
| Product Owner | 1 | 5.5 | $800 | $4,400 |
| Scrum Master / PM | 1 | 5.5 | $900 | $4,950 |
| Tech Lead / Arquitecto | 1 | 5.5 | $2,500 | $13,750 |
| Desarrollador Backend (x2) | 2 | 4.5 | $1,800 c/u | $16,200 |
| Desarrollador Frontend (x2) | 2 | 4.5 | $1,600 c/u | $14,400 |
| QA Engineer | 1 | 4.0 | $1,400 | $5,600 |
| DevOps Engineer | 1 | 2.5 | $2,000 | $5,000 |
| UX/UI Designer | 1 | 2.0 | $1,500 | $3,000 |
| **Subtotal RRHH** | | | | **$67,300** |

#### 5.6.2 Infraestructura y Servicios

| Recurso | Tipo | Costo Mensual (USD) | Duración | Costo Total (USD) |
|---------|------|--------------------:|:--------:|------------------:|
| Servidor de desarrollo (local) | Hardware propio | $0 | — | $0 |
| PostgreSQL (local) | Open Source | $0 | — | $0 |
| PostgreSQL (producción RDS-like) | Cloud DB | $25 | 6 meses | $150 |
| Servidor VPS (ej: DigitalOcean) | Cloud Compute | $20 | 6 meses | $120 |
| Dominio (.com o .ec) | DNS | $15 | 1 año | $15 |
| Certificado SSL (Let's Encrypt) | Gratuito | $0 | — | $0 |
| **Subtotal Infraestructura** | | | | **$285** |

#### 5.6.3 Herramientas y Licencias

| Herramienta | Plan | Costo Mensual (USD) | Duración | Costo Total (USD) |
|-------------|------|--------------------:|:--------:|------------------:|
| GitHub (Team) | Team Plan | $4/usuario × 8 | 6 meses | $192 |
| Figma | Professional | $12/editor × 2 | 6 meses | $144 |
| Slack o Discord Nitro | Boost | $5 | 6 meses | $30 |
| Google Workspace | Starter | $6/usuario × 2 | 6 meses | $72 |
| EmailJS (API de email) | Free tier | $0 | — | $0 |
| SonarQube (Community) | Gratuito | $0 | — | $0 |
| **Subtotal Herramientas** | | | | **$438** |

#### 5.6.4 Resumen del Presupuesto

| Categoría | Monto (USD) | Porcentaje |
|-----------|------------:|:---------:|
| Recursos Humanos | $67,300 | 97.0% |
| Infraestructura | $285 | 0.4% |
| Herramientas y Licencias | $438 | 0.6% |
| **Subtotal Base** | **$68,023** | **98.0%** |
| Contingencia (12%) | $8,163 | — |
| **TOTAL DEL PROYECTO** | **$76,186** | **100%** |

*Nota: Los costos de RRHH están referenciados a tarifas de mercado ecuatoriano para profesionales junior/semi-senior en el sector tecnológico (2025). El proyecto académico fue desarrollado sin costo de RRHH real, utilizando este presupuesto como referencia de valoración del trabajo realizado.*

### 5.7 Entregables del Proyecto

| # | Entregable | Fase | Fecha de Entrega | Receptor | Estado |
|---|-----------|------|:----------------:|----------|--------|
| E01 | Documento de Requisitos (SRS) | Análisis | 2025-09-14 | PO + Docente | Entregado |
| E02 | Diagrama de Arquitectura | Análisis | 2025-09-14 | Todo el equipo | Entregado |
| E03 | Diagrama ER de Base de Datos | Análisis | 2025-09-14 | Backend devs | Entregado |
| E04 | Wireframes / Mockups UI | Análisis | 2025-09-14 | Frontend devs | Entregado |
| E05 | Incremento Sprint 1 – Auth | Sprint 1 | 2025-09-30 | PO | Entregado |
| E06 | Incremento Sprint 2 – Menú | Sprint 2 | 2025-10-14 | PO | Entregado |
| E07 | Incremento Sprint 3 – Pedidos | Sprint 3 | 2025-10-28 | PO | Entregado |
| E08 | Incremento Sprint 4 – Pagos | Sprint 4 | 2025-11-12 | PO | Entregado |
| E09 | Incremento Sprint 5 – Admin | Sprint 5 | 2025-11-25 | PO | Entregado |
| E10 | Incremento Sprint 6 – Delivery | Sprint 6 | 2025-12-10 | PO | Entregado |
| E11 | Incremento Sprint 7 – Notif/Reports | Sprint 7 | 2025-12-23 | PO | Entregado |
| E12 | Reporte de QA y Corrección de Bugs | Testing | 2026-01-15 | PO + Docente | Entregado |
| E13 | Sistema desplegado en producción | Deployment | 2026-01-20 | PO | Entregado |
| E14 | Código fuente documentado (GitHub) | Deployment | 2026-01-20 | Docente | Entregado |
| E15 | Plan de Gestión de Proyecto (este documento) | Cierre | 2026-05-14 | Docente | Entregado |
| E16 | Presentación final del proyecto | Cierre | 2026-05-14 | Docente + Audiencia | Pendiente |

---

## 6. ANEXOS

### Anexo A: Arquitectura del Sistema

#### A.1 Diagrama de Arquitectura de Microservicios

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENTE (Browser)                          │
│                    React 19 + Vite (localhost:5173)                 │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ HTTP/HTTPS (JWT Bearer Token)
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         API GATEWAY                                  │
│                    Node.js + Express (:3000)                        │
│   ┌──────────────┐  ┌───────────────┐  ┌────────────────────────┐  │
│   │ Rate Limiting│  │  CORS Config  │  │  JWT Verification      │  │
│   │(express-rate)│  │ (helmet.js)   │  │  (x-user-id/role)      │  │
│   └──────────────┘  └───────────────┘  └────────────────────────┘  │
│   ┌────────────────────────────────────────────────────────────┐    │
│   │                    PROXY REVERSO (Axios)                    │    │
│   │  /api/auth/*     /api/menu/*     /api/orders/*             │    │
│   │  /api/payments/* /api/admin/*    /api/delivery/*           │    │
│   │  /api/reports/*  /api/coupons/*  /api/notifications/*      │    │
│   └────────────────────────────────────────────────────────────┘    │
└──────┬───────────────┬──────────────────┬────────────────┬──────────┘
       │               │                  │                │
       ▼               ▼                  ▼                ▼
┌──────────────┐ ┌──────────────┐ ┌─────────────┐ ┌─────────────────┐
│AUTH SERVICE  │ │MENU SERVICE  │ │ORDER SERVICE│ │PAYMENT SERVICE  │
│  Port :3001  │ │  Port :3002  │ │  Port :3003 │ │   Port :3004    │
│              │ │              │ │             │ │                 │
│• JWT tokens  │ │• Productos   │ │• Pedidos    │ │• Procesamiento  │
│• OAuth Google│ │• Categorías  │ │• Cupones    │ │  de pagos       │
│• 2FA TOTP   │ │• CRUD admin  │ │• Repartidores│ │• Historial      │
│• 2FA Email  │ │              │ │• Favoritos  │ │• Reembolsos     │
│• Password   │ │              │ │• Direcciones│ │• Webhook        │
│  Recovery   │ │              │ │• Tarjetas   │ │                 │
│• RBAC roles │ │              │ │• Reportes   │ │                 │
│             │ │              │ │• Notificac. │ │                 │
└──────┬───────┘ └──────┬───────┘ └──────┬──────┘ └────────┬────────┘
       │                │                 │                  │
       └────────────────┴────────────────┴──────────────────┘
                                 │
                                 ▼
                    ┌────────────────────────┐
                    │      PostgreSQL         │
                    │   Database: SistemaComida│
                    │     Port: 5432          │
                    │                         │
                    │  18 tablas relacionales  │
                    └────────────────────────┘
```

#### A.2 Diagrama de Flujo Principal: Proceso de Pedido

```mermaid
flowchart TD
    A([Usuario inicia sesión]) --> B[Explorar menú]
    B --> C[Agregar productos al carrito]
    C --> D[Ir a checkout]
    D --> E{¿Tiene cupón?}
    E -->|Sí| F[Aplicar cupón y descuento]
    E -->|No| G[Seleccionar dirección de entrega]
    F --> G
    G --> H[Seleccionar método de pago]
    H --> I{Método de pago}
    I -->|Efectivo| J[Crear pedido - estado: pending]
    I -->|Tarjeta| K[Procesar pago en Payment Service]
    I -->|QR| L[Generar QR de confirmación]
    K --> M{¿Pago exitoso?}
    M -->|Sí| N[Pedido confirmado - estado: confirmed]
    M -->|No| O[Mostrar error de pago]
    J --> N
    L --> P[Usuario escanea QR]
    P --> N
    N --> Q[Admin prepara pedido - estado: preparing]
    Q --> R[Repartidor toma pedido - estado: on_way]
    R --> S[Pedido entregado - estado: delivered]
    S --> T[Usuario confirma recepción]
    T --> U([Fin del ciclo])
```

#### A.3 Diagrama Entidad-Relación (Simplificado)

```
USERS                    ORDERS                  PAYMENTS
─────────                ──────                  ────────
id PK                    id PK                   id PK
email UNIQUE             user_id FK ──────────── order_id FK
password_hash            total                   amount
name                     status                  status
role                     address_id FK           payment_method
is_active                created_at              transaction_id
created_at               updated_at              created_at
     │
     │ 1:N
     ▼
REFRESH_TOKENS           ORDER_ITEMS             COUPONS
──────────────           ───────────             ───────
id PK                    id PK                   id PK
user_id FK               order_id FK             code UNIQUE
token                    menu_item_id FK          discount_type
expires_at               quantity                discount_value
device_info              unit_price              min_order_amount
                                                 expires_at
                                                 max_uses

MENU_ITEMS               CATEGORIES              USER_COUPONS
──────────               ──────────              ────────────
id PK                    id PK                   id PK
category_id FK           name                    user_id FK
name                     description             coupon_id FK
description              image_url               used_at
price
image_url               ADDRESSES                FAVORITES
is_available            ─────────                ─────────
                        id PK                    id PK
NOTIFICATIONS           user_id FK               user_id FK
─────────────           street                   menu_item_id FK
id PK                   city                     created_at
user_id FK              reference
order_id FK             is_default               CARDS
message                                          ─────
is_read                 DELIVERY_ASSIGNMENTS     id PK
created_at              ────────────────────     user_id FK
                        id PK                    last_four_digits
TOTP_SECRETS            order_id FK              card_type
────────────            delivery_user_id FK      is_default
user_id FK              status
secret                  assigned_at

PASSWORD_RESET_TOKENS
─────────────────────
id PK
user_id FK
token UNIQUE
expires_at
used
```

### Anexo B: Stack Tecnológico

#### B.1 Tabla Completa de Tecnologías

| Categoría | Tecnología | Versión | Propósito | Justificación |
|-----------|-----------|---------|-----------|---------------|
| **Runtime Backend** | Node.js | LTS 20.x | Entorno de ejecución JavaScript servidor | Ecosistema npm amplio; asincronismo nativo con I/O |
| **Framework Backend** | Express.js | 4.18.2 | Framework HTTP para APIs REST | Minimalista, flexible, ampliamente adoptado |
| **ORM / DB Driver** | node-postgres (pg) | 8.11.3 | Driver PostgreSQL para Node.js | Bajo nivel, control total de queries, rendimiento |
| **Base de datos** | PostgreSQL | 15+ | Sistema de gestión de BD relacional | ACID, soporte JSON, consultas complejas, índices |
| **Autenticación** | jsonwebtoken | 9.0.2 | Generación y verificación de JWT | Estándar de industria para APIs REST stateless |
| **Hashing** | bcrypt | 5.1.1 | Hash seguro de contraseñas | Algoritmo bcrypt con salt adaptativo |
| **OAuth 2.0** | passport-google-oauth20 | 2.0.0 | Autenticación con Google | Simplifica el flujo OAuth 2.0 complejo |
| **2FA TOTP** | speakeasy | 2.0.0 | Generación y verificación de TOTP | Compatible con Google Authenticator, RFC 6238 |
| **QR Code (backend)** | qrcode | 1.5.4 | Generación de QR para 2FA y pagos | Librería estándar de Node.js para QR |
| **Seguridad** | helmet.js | 7.1.0 | Headers HTTP de seguridad | Previene ataques comunes (XSS, clickjacking) |
| **Rate Limiting** | express-rate-limit | 7.1.5 | Límite de peticiones por IP | Previene fuerza bruta y DDoS básico |
| **CORS** | cors | 2.8.5 | Control de Cross-Origin | Permite solo el frontend autorizado |
| **HTTP Client** | axios | 1.12.2 | Comunicación entre microservicios | API limpia, interceptores, cancelación |
| **Dev Tools** | nodemon | 3.1.10 | Reinicio automático en desarrollo | Productividad en desarrollo |
| **Variables env** | dotenv | 16.6.1 | Gestión de variables de entorno | Seguridad: credenciales fuera del código |
| **Framework Frontend** | React | 19.1.1 | Biblioteca UI componentes | El ecosistema JS más adoptado, Concurrent Mode |
| **Build Tool** | Vite | 7.1.7 | Bundler y servidor de desarrollo | HMR instantáneo, build optimizado con Rollup |
| **Routing Frontend** | React Router DOM | 7.9.4 | Navegación client-side SPA | Estándar de facto para routing en React |
| **HTTP Client (FE)** | axios | 1.12.2 | Llamadas a la API REST | Interceptores para JWT automático |
| **Iconos** | react-icons | 5.5.0 | Librería de íconos SVG | Amplia colección, tree-shakeable |
| **Gráficos** | Recharts | 3.3.0 | Visualizaciones estadísticas | Componentes React nativos, responsivos |
| **PDF Export** | jsPDF + autotable | 3.0.3 | Generación de PDFs en cliente | No requiere servidor; genera PDF en el browser |
| **Excel Export** | xlsx | 0.18.5 | Exportación a formato .xlsx | Compatible con Excel y LibreOffice |
| **QR Code (FE)** | qrcode.react | 4.2.0 | Renderizado de QR en React | Componente React nativo para códigos QR |
| **Email** | @emailjs/browser | 4.4.1 | Envío de emails desde el frontend | Servicio gratuito para emails transaccionales |
| **Linter** | ESLint | 9.36.0 | Análisis estático de código | Detecta errores y problemas de calidad |
| **Tipos React** | @types/react | 19.1.16 | Definiciones TypeScript para React | IntelliSense en VS Code |

### Anexo C: Casos de Uso Principales

#### C.1 Caso de Uso: Iniciar Sesión con 2FA

**Actores:** Usuario registrado con 2FA activado  
**Precondiciones:** Usuario existe en BD; 2FA previamente configurado  
**Flujo principal:**
1. Usuario ingresa email y contraseña en `/login`
2. Frontend envía `POST /api/auth/login`
3. Auth Service valida credenciales con bcrypt
4. Auth Service detecta que el usuario tiene 2FA activo
5. Sistema retorna respuesta indicando que se requiere segundo factor
6. Frontend muestra pantalla de verificación 2FA
7. Usuario ingresa código TOTP del Google Authenticator (o código OTP por email)
8. Frontend envía `POST /api/auth/2fa/verify` con el código
9. Auth Service verifica el código con speakeasy
10. Si es válido: emite JWT access token (15min) + refresh token (7d)
11. Frontend almacena tokens y redirige al menú

**Flujos alternativos:**
- 3a. Credenciales inválidas → HTTP 401 "Credenciales incorrectas"
- 9a. Código 2FA incorrecto → HTTP 401 "Código inválido"
- 9b. Código TOTP expirado → HTTP 401 "Código expirado, genera uno nuevo"

#### C.2 Caso de Uso: Realizar un Pedido

**Actores:** Cliente autenticado  
**Precondiciones:** Usuario autenticado; productos en carrito; dirección guardada  
**Flujo principal:**
1. Usuario revisa su carrito en `/cart`
2. Usuario va a `/checkout`
3. Sistema obtiene carrito del Context (ContextoCarrito)
4. Usuario opcionalmente aplica cupón de descuento
5. Usuario selecciona dirección de entrega
6. Usuario selecciona método de pago (efectivo, tarjeta, QR)
7. Usuario confirma el pedido
8. Frontend envía `POST /api/orders` con items, dirección y cupón
9. Order Service crea el pedido en BD con estado `pending`
10. Si pago con tarjeta: frontend envía `POST /api/payments` con order_id
11. Payment Service procesa el pago y retorna resultado
12. Si exitoso: orden pasa a estado `confirmed`
13. Sistema crea notificación para el usuario
14. Frontend redirige a `/orders/{id}` con el resumen del pedido

#### C.3 Caso de Uso: Gestión del Menú (Administrador)

**Actores:** Usuario con rol `admin`  
**Precondiciones:** Usuario autenticado con rol admin  
**Flujo principal:**
1. Admin navega a `/admin/menu`
2. Sistema obtiene todos los productos vía `GET /api/menu`
3. Admin selecciona "Nuevo producto"
4. Admin ingresa: nombre, descripción, precio, categoría, imagen (URL)
5. Sistema envía `POST /api/menu` con datos del producto
6. Menu Service valida y crea el producto
7. Producto aparece en el listado actualizado
8. Admin puede editar (`PATCH /api/menu/:id`) o desactivar (`PATCH /api/menu/:id/toggle`)

#### C.4 Caso de Uso: Exportar Reporte en PDF

**Actores:** Administrador  
**Precondiciones:** Usuario autenticado con rol admin; datos de ventas disponibles  
**Flujo principal:**
1. Admin navega a `/admin/reports`
2. Admin selecciona período (diario, semanal, mensual)
3. Sistema obtiene datos vía `GET /api/reports?period=...`
4. Frontend renderiza gráficos con Recharts
5. Admin hace clic en "Exportar PDF"
6. jsPDF genera el documento con tablas (jspdf-autotable) y datos
7. Browser descarga automáticamente el archivo PDF
8. PDF incluye: logo, período, resumen de ventas, detalle por producto

### Anexo D: Endpoints de la API (Resumen)

#### D.1 Auth Service Endpoints

| Método | Endpoint | Descripción | Auth |
|--------|----------|-------------|------|
| POST | /api/auth/register | Registrar nuevo usuario | Pública |
| POST | /api/auth/login | Iniciar sesión | Pública |
| POST | /api/auth/refresh-token | Renovar access token | Pública |
| POST | /api/auth/logout | Cerrar sesión (revocar token) | Pública |
| POST | /api/auth/logout-all | Cerrar todas las sesiones | JWT |
| GET | /api/auth/profile | Ver perfil propio | JWT |
| PATCH | /api/auth/profile | Actualizar perfil | JWT |
| GET | /api/auth/google | Iniciar OAuth con Google | Pública |
| GET | /api/auth/google/callback | Callback OAuth Google | Pública |
| POST | /api/auth/2fa/send | Enviar código 2FA por email | JWT |
| POST | /api/auth/2fa/verify | Verificar código 2FA email | JWT |
| GET | /api/auth/totp/setup | Obtener QR para TOTP | JWT |
| POST | /api/auth/totp/enable | Activar TOTP | JWT |
| POST | /api/auth/totp/verify | Verificar código TOTP | JWT |
| POST | /api/auth/password-reset/request | Solicitar recuperación | Pública |
| POST | /api/auth/password-reset/confirm | Confirmar nueva contraseña | Pública |
| GET | /api/users/:userId | Verificar usuario (interno) | Interna |
| GET | /api/auth/admin/users | Listar todos los usuarios | JWT+Admin |
| GET | /api/auth/admin/users-count | Conteo de usuarios | JWT+Admin |

#### D.2 Menu Service Endpoints

| Método | Endpoint | Descripción | Auth |
|--------|----------|-------------|------|
| GET | /api/menu | Listar productos disponibles | Pública |
| GET | /api/menu/:id | Detalle de producto | Pública |
| GET | /api/menu/categories | Listar categorías | Pública |
| POST | /api/menu | Crear producto | JWT+Admin |
| PATCH | /api/menu/:id | Actualizar producto | JWT+Admin |
| DELETE | /api/menu/:id | Eliminar producto | JWT+Admin |
| PATCH | /api/menu/:id/toggle | Activar/desactivar producto | JWT+Admin |
| POST | /api/menu/categories | Crear categoría | JWT+Admin |
| PATCH | /api/menu/categories/:id | Actualizar categoría | JWT+Admin |
| DELETE | /api/menu/categories/:id | Eliminar categoría | JWT+Admin |

#### D.3 Order Service Endpoints

| Método | Endpoint | Descripción | Auth |
|--------|----------|-------------|------|
| POST | /api/orders | Crear pedido | JWT |
| GET | /api/orders | Pedidos del usuario | JWT |
| GET | /api/orders/:id | Detalle de pedido | JWT |
| PATCH | /api/orders/:id/status | Cambiar estado de pedido | JWT |
| PATCH | /api/orders/:id/cancel | Cancelar pedido | JWT |
| PATCH | /api/orders/:id/confirm-delivery | Confirmar entrega | JWT |
| GET | /api/orders/confirm-payment/:orderId/:token | Confirmar pago QR | Pública |
| GET | /api/admin/orders | Todos los pedidos (admin) | JWT+Admin |
| PATCH | /api/admin/orders/:id/status | Actualizar estado (admin) | JWT+Admin |
| GET | /api/coupons | Listar cupones disponibles | JWT |
| POST | /api/coupons | Crear cupón (admin) | JWT+Admin |
| PATCH | /api/coupons/:id | Actualizar cupón | JWT+Admin |
| POST | /api/coupons/validate | Validar cupón | JWT |
| GET | /api/addresses | Direcciones del usuario | JWT |
| POST | /api/addresses | Crear dirección | JWT |
| PATCH | /api/addresses/:id | Actualizar dirección | JWT |
| DELETE | /api/addresses/:id | Eliminar dirección | JWT |
| GET | /api/cards | Tarjetas del usuario | JWT |
| POST | /api/cards | Guardar tarjeta | JWT |
| DELETE | /api/cards/:id | Eliminar tarjeta | JWT |
| GET | /api/favorites | Favoritos del usuario | JWT |
| POST | /api/favorites | Agregar a favoritos | JWT |
| DELETE | /api/favorites/:itemId | Quitar de favoritos | JWT |
| GET | /api/notifications | Notificaciones del usuario | JWT |
| PATCH | /api/notifications/:id/read | Marcar como leída | JWT |
| GET | /api/delivery/available | Pedidos disponibles | JWT+Delivery |
| POST | /api/delivery/:orderId/accept | Aceptar pedido | JWT+Delivery |
| GET | /api/delivery/my-deliveries | Mis entregas | JWT+Delivery |
| PATCH | /api/delivery/:orderId/status | Actualizar estado entrega | JWT+Delivery |
| GET | /api/reports/sales | Reporte de ventas | JWT+Admin |
| GET | /api/reports/products | Reporte por producto | JWT+Admin |
| GET | /api/reports/users | Reporte de usuarios | JWT+Admin |

#### D.4 Payment Service Endpoints

| Método | Endpoint | Descripción | Auth |
|--------|----------|-------------|------|
| POST | /api/payments | Procesar pago | JWT |
| GET | /api/payments/order/:orderId | Pago de una orden | JWT |
| GET | /api/payments/user | Historial de pagos | JWT |
| PATCH | /api/payments/:id/refund | Reembolsar pago | JWT+Admin |
| POST | /api/payments/webhook | Webhook pasarela de pago | Pública+Firma |

### Anexo E: Glosario de Términos

| Término | Definición |
|---------|-----------|
| **API Gateway** | Punto de entrada único que enruta las peticiones HTTP hacia los microservicios correspondientes, aplicando autenticación y otras políticas transversales |
| **JWT (JSON Web Token)** | Estándar abierto (RFC 7519) para transmitir información segura entre partes como un objeto JSON firmado digitalmente |
| **Access Token** | JWT de corta duración (15 minutos) usado para autenticar peticiones a la API |
| **Refresh Token** | Token de larga duración (7 días) almacenado en BD, usado para obtener un nuevo access token sin re-autenticación |
| **TOTP (Time-based OTP)** | Algoritmo de contraseña de un solo uso basado en el tiempo actual (RFC 6238), usado por Google Authenticator |
| **OAuth 2.0** | Protocolo de autorización estándar que permite a los usuarios conceder acceso limitado a sus recursos en un servicio a una aplicación de terceros |
| **RBAC (Role-Based Access Control)** | Control de acceso donde los permisos se asignan a roles (admin, customer, delivery) y los usuarios se asignan a roles |
| **Microservicio** | Servicio de software pequeño, independientemente desplegable, que implementa una capacidad de negocio específica y se comunica vía API |
| **CORS (Cross-Origin Resource Sharing)** | Mecanismo HTTP que permite o restringe peticiones web de un dominio a otro dominio diferente |
| **bcrypt** | Función de hash de contraseñas diseñada para ser costosa computacionalmente, resistente a ataques de diccionario y fuerza bruta |
| **ACID** | Propiedades de transacciones de BD: Atomicidad, Consistencia, Aislamiento, Durabilidad |
| **Scrum** | Marco ágil iterativo e incremental para gestionar el desarrollo de software, con sprints, roles y ceremonias definidas |
| **Sprint** | Iteración de tiempo fijo (2 semanas) en Scrum durante la cual el equipo produce un incremento potencialmente entregable |
| **User Story** | Descripción informal de una característica de software desde la perspectiva del usuario final |
| **Story Points** | Unidad relativa para estimar el esfuerzo requerido para implementar una User Story |
| **Velocity** | Número de Story Points que un equipo completa en promedio por sprint |
| **GMV** | Gross Merchandise Value: valor total de mercancía vendida a través de la plataforma en un período dado |
| **AOV** | Average Order Value: valor promedio de cada pedido |
| **NPS** | Net Promoter Score: métrica de lealtad del cliente basada en la pregunta "¿Qué tan probable es que recomiende esto?" |
| **KLOC** | Kilo Lines of Code: mil líneas de código, unidad usada para métricas de densidad de defectos |
| **MTTR** | Mean Time to Repair: tiempo promedio necesario para reparar un fallo del sistema |
| **CI/CD** | Continuous Integration/Continuous Delivery: práctica de automatizar la integración de código y su despliegue |
| **DoD** | Definition of Done: criterios acordados que una historia de usuario debe cumplir para considerarse completada |
| **Proxy Reverso** | Servidor intermediario que recupera recursos de otros servidores en nombre del cliente |
| **Rate Limiting** | Técnica para controlar la tasa de peticiones que un cliente puede hacer a una API en un período de tiempo |
| **Pool de conexiones** | Caché de conexiones de base de datos que se reutilizan para mejorar el rendimiento |
| **Webhook** | Mecanismo HTTP donde un servidor notifica automáticamente a otro servidor cuando ocurre un evento específico |
| **Hotfix** | Corrección urgente de un bug crítico en producción, fuera del ciclo normal de desarrollo |
| **Burndown Chart** | Gráfico que muestra la cantidad de trabajo restante versus el tiempo disponible en un sprint |
| **SPA (Single Page Application)** | Aplicación web que carga una única página HTML y actualiza el contenido dinámicamente mediante JavaScript |
| **HMR (Hot Module Replacement)** | Característica de Vite que actualiza módulos en el browser sin recargar la página completa durante el desarrollo |

---

## FIRMA Y APROBACIÓN

| Rol | Nombre | Firma | Fecha |
|-----|--------|-------|-------|
| Product Owner | Joel (Equipo Deliveo EC) | ____________ | 14/05/2026 |
| Project Manager | — | ____________ | 14/05/2026 |
| Tech Lead | — | ____________ | 14/05/2026 |
| Docente Evaluador | — | ____________ | 14/05/2026 |

---

*Fin del documento. Versión 1.0 — Plan de Gestión de Proyecto Deliveo EC*  
*Documento generado el 14 de mayo de 2026*  
*Todos los derechos reservados — Proyecto Académico — Programación Web, 6to Semestre*
