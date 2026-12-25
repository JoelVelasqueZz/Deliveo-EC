# Imágenes pendientes

Las fotos se generan con la IA de Canva, que da pocas y con pausas entre una y otra. Si un plato no tiene foto, la app dibuja uno en su lugar.

## Cómo añadir una

1. Genera la imagen en proporción 4:3 con la descripción base, cambiando `[PLATO]` por el texto de la tabla.
2. Guárdala en WebP, de 900 px de ancho, en `frontend/public/imagenes/productos/`, con el nombre de la tabla.
3. Pon su ruta en el `image_url` de ese producto, en `base-de-datos/ejemplo.json`. En una instalación ya hecha, cámbiala desde el panel del restaurante, en Menú, o añádela a la lista de `base-de-datos/poner-fotos.js` y ejecútalo.
4. Si la web está encendida con `iniciar-deliveo.bat`, apágala y vuelve a encenderla: las fotos se copian al arrancar.

Descripción base, igual para todas para que parezcan de la misma sesión de fotos:

> Editorial food photograph for a restaurant menu. A pale matte off-white stone table seen from a three-quarter angle, soft natural window light coming from the left, gentle long shadows, very shallow clutter. In the centre **[PLATO]**. Fresh, appetizing, realistic textures, true-to-life colours, calm empty space around the food. No text, no letters, no logos, no brands, no watermark, no people, no hands, no packaging.

## Platos con una foto parecida

Todos los platos de ejemplo tienen foto. Estos llevan una de Pexels ([origen y licencia](creditos-imagenes.md)) hasta que haya una generada con el mismo estilo que el resto. Al cambiarla por otra con el mismo nombre de archivo, no hay que tocar la base.

| Restaurante | Plato | Archivo | `[PLATO]` |
| --- | --- | --- | --- |
| Brote Contento | Ensalada tibia de vegetales | `ensalada-tibia.webp` | a white plate of warm roasted vegetables with zucchini, eggplant, bell pepper and herbs |
| Dulce Trasnoche | Café pasado | `cafe-pasado.webp` | a white ceramic cup of black filter coffee on a saucer |
| Dulce Trasnoche | Capuchino | `capuchino.webp` | a white ceramic cup of cappuccino with milk foam on a saucer |

## Fotos por renovar

- `coca-cola.webp` muestra la marca de la gaseosa. Descripción: a tall clear glass of dark cola with ice cubes and a lemon slice.
- Las otras 16 de La Esquina Naranja son de una tanda anterior. Se ven bien, pero alguna deja ver el logo antiguo y su luz es distinta.
