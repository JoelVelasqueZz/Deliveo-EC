# Guía de desarrollo

Para quien va a leer o cambiar el código. Para instalar y probar Deliveo EC basta con el [README](../README.md).

- [Cómo está organizado](#cómo-está-organizado)
- [Decisiones de diseño](#decisiones-de-diseño)
- [Quién recibe qué en cada pedido](#quién-recibe-qué-en-cada-pedido)
- [Pruebas](#pruebas)
- [Actualizar una instalación anterior](#actualizar-una-instalación-anterior)

## Cómo está organizado

| Carpeta | Qué contiene |
| --- | --- |
| `frontend` | La web, en React |
| `backend` | El gateway (`ms0`) y los cuatro servicios (`ms1` a `ms4`) |
| `movil` | Las dos apps de Android y lo que comparten: [movil/README.md](../movil/README.md) |
| `base-de-datos` | Tablas, datos de ejemplo y scripts: [base-de-datos/README.md](../base-de-datos/README.md) |
| `servidor` | Lo que enciende la aplicación en el wifi de casa |
| `docker` | Configuración de los contenedores |
| `pruebas` | Pruebas automáticas y entorno para probar a mano |
| `documentos` | Esta guía, la [guía de calidad](guia-calidad.md), los planes y las capturas |

Los cinco servicios tienen las mismas carpetas dentro de `src`; el gateway es el único sin base de datos:

| Carpeta | Qué contiene |
| --- | --- |
| `configuracion` | El `.env` y las conexiones |
| `rutas` | Qué dirección llama a qué función |
| `intermediarios` | Comprobaciones previas: sesión, rol y límites |
| `controladores` | Reciben la petición y responden |
| `servicios` | Reglas del negocio y comunicación con otros servicios |

En `frontend/src` hay una carpeta por área (`cuenta`, `menu`, `pago`, `pedidos`, `restaurante`, `administracion` y `repartidor`) con sus páginas, componentes, estilos y llamadas a la API. En `compartido` está lo que usan todas, y no importa nada de ellas.

Reglas para que siga así:

- **Nombres:** en español, en minúsculas, con guiones y sin tildes ni ñ. Los componentes de React van en `MayusculaInicial.jsx`, con su `.css` al lado, y los hooks en `useAlgo.js`, porque React los reconoce así.
- **Un servicio no importa código de otro.** Algunas piezas están copiadas a propósito, como `servicios/interno.js`. Si cambias una copia, cambia todas: la prueba `S13` avisa si no son iguales.

## Decisiones de diseño

- **Una base por servicio.** Cada una tiene su usuario, y PostgreSQL rechaza a los demás. Más detalles en [base-de-datos/README.md](../base-de-datos/README.md).
- **El dinero cuadra siempre.** El reparto entre restaurante, repartidor y plataforma se calcula en un solo archivo, y la base no acepta un pedido cuyas partes no sumen el total.
- **Si un servicio falla, el pedido no se pierde.** Lo que quedó pendiente de avisar a otro servicio se guarda en la misma transacción y se reintenta.
- **Los cambios llegan solos.** El estado del pedido y las notificaciones viajan por SSE, sin recargar la página.
- **Un correo por pedido.** El comprobante sale al entregarse, con los montos guardados del pedido, sin recalcular nada. Lo demás se avisa con notificaciones.
- **Cuentas protegidas.** Verificación en dos pasos por correo o aplicación, límite de intentos, sesiones que se revocan y permisos comprobados en cada ruta.
- **Pensada para todos.** Contraste AA en todas las pantallas, uso en celular desde 375 px y respeto por quien pide menos movimiento.

## Quién recibe qué en cada pedido

Productos por 20,00, envío de 2,50, propina de 1,50 y comisión del 20 %, que se calcula sin IVA:

| | Sin cupón | Cupón 20 % de la plataforma | Cupón 20 % del restaurante |
| --- | --- | --- | --- |
| **Paga el cliente** | **27,00** | **22,40** | **22,40** |
| Restaurante | 19,00 | 18,40 | 15,20 |
| Repartidor | 4,00 | 4,00 | 4,00 |
| Plataforma | 4,00 | 0,00 | 3,20 |

El cálculo está solo en `backend/ms3-pedidos/src/servicios/precios.js`. Cada pedido guarda sus montos.

## Pruebas

Con la aplicación instalada [sin Docker](../README.md#instalarla-sin-docker), desde la carpeta del proyecto:

```powershell
node pruebas/ejecutar.js
```

Crea bases temporales `deliveo_pruebas_*`, las borra al terminar y no toca los datos reales ni envía correos. Una de ellas comprueba que ningún usuario entra a la base de otro, así que necesita haber usado `--accesos` al crear las bases.

Las pruebas `7a` y `7b` intentan entrar con una clave antigua que ya no está en el repositorio. Si no pones `SECRETO_ANTIGUO` en `pruebas/.env`, salen como `SIN PROBAR`.

Para probar la aplicación a mano, con cuentas y datos de prueba:

```powershell
node pruebas/navegador.js
```

Con `node pruebas/navegador.js --demo` se abre con los datos de demostración en lugar de los de prueba.

Con ella encendida sin `--demo`, en otra terminal, este comando abre las 49 pantallas en 1280 y 375 px y avisa de textos con poco contraste, campos sin etiqueta, errores de consola y lo que se salga a lo ancho:

```powershell
node pruebas/pantallas.js
```

Las apps tienen sus propias pruebas: [movil/README.md](../movil/README.md#probar).

En GitHub, cada cambio pasa por las pruebas, ESLint, la compilación y un arranque completo con Docker. `npm audit` también se ejecuta, pero solo avisa. Está en [.github/workflows/comprobar.yml](../.github/workflows/comprobar.yml).

## Actualizar una instalación anterior

Si ya tenías la versión de un solo restaurante, respalda las bases con `pg_dump`, apaga los servicios, baja el código nuevo y ejecuta:

```powershell
node base-de-datos/actualizar-sesion-5.js
```

Conserva pedidos, cuentas y pagos. Compara cada fila antes de guardar y, si algo cambió de más, no guarda nada.
