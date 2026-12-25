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

Son de una tanda anterior, de La Esquina Naranja, y su luz es distinta. Tienen ya el nombre de archivo definitivo: basta con reemplazarlas, sin tocar la base. Van en orden, primero las que muestran el logo antiguo.

| Muestra el logo antiguo | Archivo | `[PLATO]` |
| --- | --- | --- |
| Sí | `hamburguesa-bbq.webp` | a white plate with a barbecue burger: sesame bun, beef patty, smoked cheese, crispy onion rings, bacon and glossy barbecue sauce |
| Sí | `hamburguesa-clasica.webp` | a white plate with a classic burger: sesame bun, beef patty, melted cheddar, lettuce, tomato, onion and a creamy sauce |
| Sí | `hamburguesa-doble.webp` | a white plate with a tall double burger: two beef patties, two slices of melted cheese, bacon and caramelized onion |
| Sí | `hamburguesa-vegetariana.webp` | a white plate with a veggie burger on a wholemeal bun: lentil and quinoa patty, avocado, lettuce, tomato and vegan mayonnaise |
| Sí | `bucket-individual.webp` | a plain white bowl with four pieces of crispy fried chicken, a small dish of french fries, a bread roll and a glass of cola with ice |
| Sí | `combo-familiar.webp` | a large white platter with eight pieces of crispy fried chicken, a big bowl of french fries, a bowl of coleslaw and four glasses of cola with ice |
| Sí | `nuggets.webp` | a white plate with golden breaded chicken nuggets and a small white bowl of dipping sauce |
| Sí | `pizza-pepperoni.webp` | a whole pepperoni pizza with tomato sauce, melted mozzarella and oregano on a white plate |
| Sí | `pizza-hawaiana.webp` | a whole Hawaiian pizza with ham, pineapple, melted mozzarella and oregano on a white plate |
| Sí | `pizza-margarita.webp` | a whole margherita pizza with tomato sauce, fresh mozzarella and basil leaves on a white plate |
| Sí | `pizza-cuatro-quesos.webp` | a whole white four cheese pizza with mozzarella, parmesan, gorgonzola and provolone, without tomato sauce, on a white plate |
| Sí | `agua-mineral.webp` | a clear unlabelled bottle of still water with fine droplets, next to a glass of water |
| No | `alitas-picantes.webp` | a white plate with twelve crispy chicken wings in spicy red sauce, celery sticks and a small bowl of ranch dressing |
| No | `jugo-naranja.webp` | a clear glass of freshly squeezed orange juice next to a halved orange |
| No | `limonada.webp` | a clear glass of frozen lemonade with crushed ice, mint leaves and a lime slice |
| No | `helado-vainilla.webp` | a glass dessert cup with two scoops of vanilla ice cream and chocolate topping |

Dos fotos deben servir para varios platos: `hamburguesa-vegetariana.webp`, también para la hamburguesa de lenteja de Brote Contento, y `limonada.webp`, para la limonada con hierbabuena de Brote Contento y la de Limón Marinero.
