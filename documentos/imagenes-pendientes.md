# Imágenes pendientes

Las fotos se generan con la IA de Canva, que da pocas y con pausas entre una y otra. Mientras falte una, la app dibuja un plato en su lugar.

## Cómo añadir una

1. Genera la imagen en proporción 4:3 con la descripción base, cambiando `[PLATO]` por el texto de la tabla.
2. Guárdala en WebP, de 900 px de ancho, en `frontend/public/imagenes/productos/`, con el nombre de la tabla.
3. Pon su ruta en el `image_url` de ese producto, en `base-de-datos/ejemplo.json`. En una instalación ya hecha, cámbiala desde el panel del restaurante, en Menú.

Descripción base, igual para todas para que parezcan de la misma sesión de fotos:

> Editorial food photograph for a restaurant menu. A pale matte off-white stone table seen from a three-quarter angle, soft natural window light coming from the left, gentle long shadows, very shallow clutter. In the centre **[PLATO]**. Fresh, appetizing, realistic textures, true-to-life colours, calm empty space around the food. No text, no letters, no logos, no brands, no watermark, no people, no hands, no packaging.

## Platos sin foto

| Restaurante | Plato | Archivo | `[PLATO]` |
| --- | --- | --- | --- |
| Palillo Cometa | Arroz con verduras al wok | `arroz-verduras.webp` | a white bowl of wok-fried rice with broccoli, carrot, bell pepper and spring onion |
| Palillo Cometa | Rollitos primavera | `rollitos-primavera.webp` | a white plate with four golden crispy spring rolls and a small bowl of sweet red sauce |
| Palillo Cometa | Wantán frito | `wantan-frito.webp` | a white plate with eight crispy fried wontons and a small bowl of dipping sauce |
| Palillo Cometa | Té frío de jazmín | `te-jazmin.webp` | a clear glass of iced jasmine tea with ice cubes and a few white jasmine flowers |
| Brote Contento | Bowl de pollo a la plancha | `bowl-pollo.webp` | a white bowl with sliced grilled chicken breast, brown rice, green leaves, cucumber and carrot arranged in sections |
| Brote Contento | Ensalada de la huerta | `ensalada-huerta.webp` | a white bowl of garden salad with lettuce, tomato, cucumber, radish and carrot |
| Brote Contento | Ensalada tibia de vegetales | `ensalada-tibia.webp` | a white plate of warm roasted vegetables with zucchini, eggplant, bell pepper and herbs |
| Limón Marinero | Ceviche de pescado | `ceviche-pescado.webp` | a white bowl of white fish ceviche in lime juice with red onion, cilantro and chili slices |
| Limón Marinero | Arroz marinero | `arroz-marinero.webp` | a white bowl of yellow rice with shrimp, mussels, squid and peas |
| Limón Marinero | Encebollado | `encebollado.webp` | a white bowl of Ecuadorian encebollado, tuna and cassava soup topped with pickled red onion and cilantro |
| Dulce Trasnoche | Waffle con frutas | `waffle-frutas.webp` | a white plate with a golden waffle topped with strawberries, banana and blueberries |
| Dulce Trasnoche | Café pasado | `cafe-pasado.webp` | a white ceramic cup of black filter coffee on a saucer |
| Dulce Trasnoche | Capuchino | `capuchino.webp` | a white ceramic cup of cappuccino with milk foam on a saucer |

## Fotos por renovar

- `coca-cola.webp` muestra la marca de la gaseosa. Descripción: a tall clear glass of dark cola with ice cubes and a lemon slice.
- Las otras 16 de La Esquina Naranja son de una tanda anterior. Se ven bien, pero alguna deja ver el logo antiguo y su luz es distinta.
