// Las personas de la actividad de ejemplo. Son inventadas: los nombres se combinaron al azar, las manzanas y villas
// no corresponden a nadie, los teléfonos empiezan por 0900, que no es de ninguna operadora, y los correos son .example,
// un dominio reservado que no existe. Así la app nunca le escribe ni llama a una persona real.

/** Cuánto pide cada quien: seguido, a menudo, de vez en cuando o una sola vez. */
const CLIENTES = {
  seguido: [
    ['Carlos Zambrano', 'Cdla. Kennedy Norte, mz. 712, villa 9', 'Casa crema de dos pisos, junto a la farmacia'],
    ['Gabriela Morán', 'Urdesa Central, calle Quinta 418 y Las Monjas', 'Edificio con portón negro, departamento 2B'],
    ['Andrés Cevallos', 'Alborada, sexta etapa, mz. 640, villa 12', 'Diagonal al parque de las canchas'],
    ['Daniela Quinde', 'Cdla. La Garzota, mz. 81, villa 4', 'Rejas blancas, tocar el timbre dos veces'],
    ['Jorge Pincay', 'Sauces 6, mz. 257, villa 18', 'Al lado de la panadería'],
    ['Valeria Mendoza', 'Samanes 4, mz. 408, villa 7', 'Frente a la cancha de vóley'],
    ['Kevin Arreaga', 'Av. Francisco de Orellana, edificio Mirador del Río, piso 5', 'Avisar al guardia: oficina 504'],
    ['Paola Villón', 'Cdla. Miraflores, calle Segunda 312', 'Casa esquinera con árbol de mango'],
    ['Luis Tomalá', 'Guayacanes, mz. 130, villa 22', 'Portón café, junto a la lavandería'],
    ['Mishell Bravo', 'Cdla. Bellavista, mz. 34, villa 10', 'Subiendo la loma, casa verde'],
    ['Xavier Intriago', 'Urdenor 2, mz. 219, villa 3', 'A dos cuadras del colegio'],
    ['Doménica Alvarado', 'Los Ceibos, calle Octava 127', 'Conjunto con garita, casa 14'],
  ],
  amenudo: [
    ['Fernando Lucio', 'Barrio del Centenario, calle D 215 y Rosa Borja', 'Casa antigua de color celeste'],
    ['Karla Espinoza', 'Alborada, tercera etapa, mz. 95, villa 6', 'Junto al local de copias'],
    ['Bryan Quimí', 'Sauces 3, mz. 171, villa 25', 'Peatonal, la tercera casa a la derecha'],
    ['Lorena Vera', 'Cdla. Guayaquil, mz. 14, villa 8', 'Frente al parque pequeño'],
    ['Marlon Chóez', 'Mapasingue Este, calle Cuarta 309', 'Tienda de la esquina, segundo piso'],
    ['Nathaly Suárez', 'Garzota 2, mz. 146, villa 11', 'Portón gris con plantas en la entrada'],
    ['Ricardo Baquerizo', 'Urdesa Norte, av. Tercera 521', 'Edificio Las Lomas, departamento 301'],
    ['Allison Parrales', 'Samanes 7, mz. 2215, villa 16', 'Casa de ladrillo visto'],
    ['Pedro Murillo', 'Centro, Luque 1108 y Av. Quito', 'Edificio azul, oficina 6'],
    ['Génesis Caicedo', 'Acuarela del Río, mz. 1170, villa 5', 'Pasando la farmacia, a mano izquierda'],
    ['Stalin Macías', 'Vernaza Norte, mz. 26, villa 13', 'Rejas negras, hay un perro que no muerde'],
    ['Verónica Lindao', 'Cdla. Las Garzas, mz. 9, villa 2', 'Casa blanca junto a la iglesia'],
    ['Diego Santana', 'Kennedy Vieja, calle Séptima Este 104', 'Departamento de la planta baja'],
    ['Melany Rendón', 'Cdla. Simón Bolívar, mz. 5, villa 19', 'Cerca de la terminal, portón verde'],
    ['Christian Avilés', 'Puerto Azul, mz. B4, villa 21', 'Dejar el nombre en la garita'],
  ],
  devezencuando: [
    ['Rosa Peñafiel', 'La Atarazana, mz. J2, villa 15', 'Al pie de la escalinata'],
    ['Mauricio Yépez', 'Cdla. Naval Norte, mz. 18, villa 3', 'Casa con toldo rojo'],
    ['Joselyn Ronquillo', 'Sauces 8, mz. 462, villa 30', 'Bloque del fondo, primer piso'],
    ['Hugo Salvatierra', 'Barrio Orellana, Tungurahua 712', 'Dos pisos, timbre de arriba'],
    ['Tatiana Holguín', 'Alborada, décima etapa, mz. 203, villa 9', 'Junto a la veterinaria'],
    ['Iván Carrasco', 'Cdla. Santa Leonor, mz. 7, villa 1', 'Taller de aluminio en la planta baja'],
    ['Noemí Tigrero', 'Barrio Garay, Pedro Pablo Gómez 2410', 'Entre las dos ferreterías'],
    ['Esteban Coronel', 'Ceibos Norte, av. Cuarta 88', 'Portón eléctrico, llamar al llegar'],
    ['Johanna Plúas', 'Los Esteros, mz. 31, villa 14', 'Casa amarilla frente a la cancha'],
    ['Wilson Jaramillo', 'Cdla. La Saiba, mz. F, villa 6', 'A media cuadra de la gasolinera'],
  ],
  unavez: [
    ['Camila Ortega', 'Entre Ríos, mz. X1, solar 20', 'Edificio Marina, departamento 4A'],
    ['Francisco Delgado', 'Centro, Vélez 903 y Lorenzo de Garaycoa', 'Segundo piso alto'],
    ['Sofía Barzola', 'Samanes 2, mz. 212, villa 17', 'Junto a la papelería'],
    ['Édison Cruz', 'Urbanor, mz. 118, villa 4', 'Portón de madera'],
    ['Mariuxi Reyes', 'Barrio Cuba, Domingo Comín 506', 'Casa mixta con balcón'],
    ['Leonardo Pazmiño', 'Cdla. Ietel, mz. 22, villa 8', 'Esquina con la calle principal'],
    ['Ariana Figueroa', 'Bosques del Salado, mz. 401, villa 2', 'Al final de la calle sin salida'],
    ['Gustavo Mora', 'Martha de Roldós, mz. 508, villa 27', 'Frente a la parada de buses'],
  ],
};

/** [nombre, días que lleva repartiendo] */
const REPARTIDORES = [
  ['Byron Cagua', 96], ['Freddy Anchundia', 96], ['Jonathan Mite', 95], ['Katherine Solís', 94], ['Milton Bajaña', 93],
  ['Steven Pilay', 70], ['Rubén Troya', 48], ['Darwin Orrala', 27],
];

/** Las tres cuentas con las que se entra, además de una por restaurante. */
const ACCESOS = {
  cliente: { correo: 'cliente@deliveo.example', nombre: 'Lucía Andrade', rol: 'customer' },
  repartidor: { correo: 'repartidor@deliveo.example', nombre: 'Miguel Santos', rol: 'delivery' },
  admin: { correo: 'admin@deliveo.example', nombre: 'Patricio Rivas', rol: 'admin' },
};
const DIRECCIONES_DEL_CLIENTE = [
  ['Cdla. Kennedy Norte, mz. 803, villa 15', 'Casa blanca con jardín, junto al parque'],
  ['Av. Juan Tanca Marengo, edificio Alborán, piso 3', 'Oficina 302, preguntar en recepción'],
  ['Urdesa Central, Víctor Emilio Estrada 1016', 'Casa de mis papás, timbre de la derecha'],
];

const sinTildes = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Doménica Alvarado" -> "domenica.alvarado@deliveo.example" */
const correoDe = (nombre) => `${sinTildes(nombre).replace(/[^a-z]+/g, '.')}@deliveo.example`;
const correoDelLocal = (nombre) => `${sinTildes(nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}@deliveo.example`;

module.exports = { CLIENTES, REPARTIDORES, ACCESOS, DIRECCIONES_DEL_CLIENTE, correoDe, correoDelLocal, sinTildes };
