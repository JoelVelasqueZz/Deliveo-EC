> **Documento histórico.** Describe la primera versión de la app, con entrega por QR y EmailJS, que ya no existen. Cómo funciona hoy está en el [README](../README.md).

# Guia de Gestion de Calidad — Sistema Comida Online

---

## Marco de referencia utilizado

| Estandar | Proposito |
|---|---|
| **PMBOK 7a ed.** | Gestion del proyecto y calidad por fases |
| **ISO/IEC 25010 (SQuaRE)** | Modelo de calidad del producto software |
| **WCAG 2.1** | Accesibilidad web |
| **OWASP Top 10** | Seguridad en aplicaciones web |

---

## 1. Segun PMBOK — Fases de Calidad

### 1.1 Planificacion de la Calidad

Lo que se definio antes de construir:

- **Arquitectura de microservicios** (ms0-api-gateway, ms1-autenticacion, ms2-menu, ms3-pedidos, ms4-pagos) → separacion de responsabilidades planificada
- **Roles de usuario** definidos: `admin`, `customer`, `delivery` → control de acceso planificado desde el inicio
- **Variables de entorno** por servicio → separacion de configuracion y codigo planificada

> **Brecha:** No existe un plan de calidad documentado formal, ni criterios de aceptacion escritos por funcionalidad.

---

### 1.2 Aseguramiento de la Calidad (QA)

Practicas que garantizan el proceso:

- **ESLint** configurado (`eslint.config.js`) con reglas para React Hooks → revision automatica de codigo
- **Gitignore** con exclusion de `.env` → prevencion de filtracion de secretos
- **Commits descriptivos** en git → trazabilidad del trabajo

> **Brecha:** No hay pruebas automatizadas (ni unitarias, ni de integracion), no hay **Husky** para validar antes de cada commit, y no hay **CI/CD** (GitHub Actions, etc.).

---

### 1.3 Control de la Calidad

Mecanismos activos en el sistema:

- Validacion de **formato de email** con regex (`controladores/autenticacion.js`)
- Validacion de **longitud minima de contrasena** (6 caracteres, `controladores/autenticacion.js`)
- **Manejo de errores** en frontend con mensajes al usuario (`IniciarSesion.jsx`, `Menu.jsx`, `FinalizarCompra.jsx`)
- **Estados de carga** (spinners) mientras el sistema procesa (`componentes.css`, `IniciarSesion.jsx`)
- **Pagina 404** personalizada (`App.jsx`)

> **Brecha:** No hay metricas de cobertura de pruebas, no hay reporte de defectos gestionado, no hay criterio formal de "Definition of Done".

---

## 2. Segun ISO/IEC 25010 — Caracteristicas del Producto

### 2.1 Seguridad Funcional — Implementada parcialmente

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Confidencialidad | JWT con expiracion (15 min), bcrypt 10 rounds | JWT_SECRET debil |
| Integridad | Tokens firmados, refresh token en BD | Tokens en localStorage (riesgo XSS) |
| Autenticacion | 2FA por email + TOTP + Google OAuth | — |
| Autorizacion | RBAC con middleware por servicio | — |
| No repudio | Sesiones con revocacion individual/global | — |
| Resistencia a ataques | Queries parametrizadas (anti SQL Injection) | Helmet y rate-limit instalados pero no activados |

---

### 2.2 Fiabilidad — Parcial

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Disponibilidad | Try-catch en todas las llamadas API | Sin Error Boundary en React → crash total en error runtime |
| Tolerancia a fallos | Refresco automatico de token con cola de solicitudes (`api.js`) | — |
| Recuperabilidad | Redirect a login si el token falla | — |

---

### 2.3 Usabilidad — Parcial

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Reconocibilidad | Labels en formularios, mensajes de error claros | — |
| Facilidad de aprendizaje | Flujo de login/registro estandar | — |
| Operabilidad | Responsive design, menu hamburguesa, viewport correcto | Sin soporte de teclado (Tab, Enter, Escape) |
| Proteccion contra errores | Validaciones de formulario antes de enviar | Sin sanitizacion de entradas (riesgo XSS desde el cliente) |
| Accesibilidad | 6 aria-labels, alt text en imagenes de productos | Ver seccion WCAG abajo |

---

### 2.4 Eficiencia en Rendimiento — No medida

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Comportamiento temporal | Vite como bundler (rapido por defecto) | Sin lazy loading, sin code splitting, todos los modulos cargados al inicio |
| Utilizacion de recursos | Animaciones CSS dedicadas (`animaciones.css`) | Las animaciones pueden afectar dispositivos de gama baja |
| Capacidad | — | Sin rate limiting activo, sin paginacion verificada |

---

### 2.5 Mantenibilidad — Buena estructura

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Modularidad | Arquitectura de microservicios, contextos React separados | — |
| Reutilizabilidad | Middlewares compartidos entre servicios | — |
| Analizabilidad | ESLint configurado | Sin TypeScript, sin Prettier |
| Capacidad de prueba | Estructura limpia por capas (controladores, intermediarios, rutas) | Sin un solo test escrito |

---

### 2.6 Compatibilidad — Parcial

| Subcaracteristica | Lo que se hizo | Brecha |
|---|---|---|
| Coexistencia | CORS configurado correctamente | Solo permite `localhost:5173` (no esta listo para produccion) |
| Interoperabilidad | API REST estandar, JWT universal | — |

---

## 3. Segun WCAG 2.1 — Accesibilidad

WCAG define 4 principios: **Perceptible, Operable, Comprensible, Robusto**

| Principio | Criterio WCAG | Estado | Evidencia |
|---|---|---|---|
| Perceptible | 1.1.1 Texto alternativo | Parcial | Alt text en productos, pero no en todas las imagenes |
| Perceptible | 1.3.1 Info y relaciones | Falla | Sin HTML semantico (`<nav>`, `<main>`, `<section>`) — todo son `<div>` |
| Perceptible | 1.4.3 Contraste (AA) | No validado | Color primario #FF6B35 sobre fondo blanco — no verificado |
| Operable | 2.1.1 Teclado | Falla | Sin soporte de navegacion por teclado en modales o menus |
| Operable | 2.4.2 Titulo de pagina | Falla | `index.html` usa titulo generico "Vite + React" |
| Comprensible | 3.1.1 Idioma de la pagina | Falla | `<html lang="en">` pero el contenido esta en Espanol |
| Comprensible | 3.3.1 Identificacion de errores | Cumple | Mensajes de error claros en formularios |
| Robusto | 4.1.2 Nombre, rol, valor | Parcial | Solo 6 aria-labels; sin aria-expanded, aria-live, aria-hidden |

> **Conclusion WCAG:** El sistema actualmente no cumple el nivel A (el minimo) en varios criterios criticos.
> Si el sistema se presenta como accesible para todos, esto es una declaracion falsa respecto al estandar.

---

## 4. Segun OWASP Top 10 — Seguridad

| Riesgo OWASP | Estado | Evidencia |
|---|---|---|
| A01 - Control de acceso roto | Mitigado | RBAC con middleware, rutas protegidas |
| A02 - Fallas criptograficas | Parcial | Bcrypt correcto; JWT_SECRET debil; tokens en localStorage |
| A03 - Inyeccion (SQL) | Mitigado | Queries parametrizadas en todos los servicios |
| A04 - Diseno inseguro | Parcial | Sin rate limiting activo, sin CSRF |
| A05 - Mala configuracion | Parcial | Helmet instalado pero no activado; credenciales hardcodeadas en DB config |
| A06 - Componentes vulnerables | Sin datos | Sin auditoria de dependencias (`npm audit`) |
| A07 - Fallas de autenticacion | Bueno | 2FA, TOTP, limite de intentos, tokens de corta duracion |
| A09 - Registro insuficiente | Falla | Sin logging de eventos de seguridad (intentos fallidos, accesos sospechosos) |

---

## 5. Resumen ejecutivo de brechas por prioridad

### Critico — corregir antes de produccion

1. Activar **Helmet.js** (ya instalado) → 3 lineas de codigo
2. Activar **express-rate-limit** (ya instalado) → 5 lineas de codigo
3. Cambiar **JWT_SECRET** a uno aleatorio de 64+ caracteres
4. Corregir `<html lang="es">` en `index.html`
5. Mover credenciales de base de datos hardcodeadas a `.env`

### Alto — antes de lanzamiento publico

6. Agregar **Error Boundary** en React para evitar pantalla en blanco
7. Validar contraste de colores (#FF6B35) con herramienta WCAG
8. Reemplazar divs por **HTML semantico** (`<nav>`, `<main>`, `<header>`)
9. Agregar `title` descriptivo en el `<head>` del HTML

### Medio — mejora continua

10. Implementar **lazy loading** de rutas con `React.lazy()`
11. Escribir al menos pruebas basicas con **Vitest** (ya usa Vite)
12. Configurar **Prettier** para uniformidad de codigo
13. Agregar `loading="lazy"` a imagenes de productos

---

## 6. Declaracion de calidad

> Este documento mapea el estado actual del producto *Sistema Comida Online* frente a los estandares ISO/IEC 25010, WCAG 2.1, OWASP Top 10 y las fases de calidad del PMBOK 7a edicion.
>
> El sistema implementa mecanismos solidos de autenticacion y autorizacion, y cumple parcialmente con los criterios de usabilidad, fiabilidad y mantenibilidad. Sin embargo, **no alcanza el nivel de conformidad A de WCAG 2.1**, por lo que no puede declararse accesible universalmente en su estado actual.
>
> Las brechas identificadas en la seccion 5 deben resolverse antes de cualquier despliegue en produccion orientado al publico general.
