// Lo que escriben las personas de la actividad de ejemplo: reseñas, respuestas de los restaurantes y reclamos.
// generar.js elige cada frase según las estrellas, los platos y lo que pasó en ese pedido, y no repite ningún texto.

/** De cada plato, lo que dice alguien contento ("bien") y alguien que no ("mal"). */
const DE_PLATOS = {
  'Burger BBQ': {
    bien: ['La Burger BBQ viene bien cargada y la salsa no empalaga.', 'La salsa BBQ de la hamburguesa es lo mejor, con ese toque ahumado.', 'Pedí la Burger BBQ y la carne llegó jugosa.', 'La BBQ me dejó lleno, buen tamaño por ese precio.', 'El pan de la Burger BBQ llegó suave y no se deshizo con la salsa.'],
    mal: ['La Burger BBQ llegó con muy poca salsa y la carne algo seca.', 'El pan de la Burger BBQ estaba aplastado y húmedo.'],
  },
  'Burger Clásica': {
    bien: ['La Burger Clásica cumple: sencilla, fresca y a buen precio.', 'Por ese precio la Clásica es la mejor opción para el almuerzo.', 'La lechuga y el tomate de la Clásica estaban frescos, se nota.', 'La Burger Clásica siempre sale igual de rica.', 'A mi hijo le encantó la Burger Clásica.'],
    mal: ['La Burger Clásica llegó más pequeña de lo que esperaba.', 'A la Burger Clásica le faltaba sazón a la carne.'],
  },
  'Burger Doble': {
    bien: ['La Burger Doble es para gente con hambre de verdad.', 'Las dos carnes de la Burger Doble en su punto.', 'La Doble trae bastante queso derretido, me gustó mucho.', 'Compartimos la Burger Doble y alcanzó para los dos.'],
    mal: ['Una de las carnes de la Burger Doble estaba muy cocida.', 'La Burger Doble vino desarmada dentro del empaque.'],
  },
  'Burger Vegetariana': {
    bien: ['Por fin una hamburguesa vegetariana con buen sabor.', 'La Burger Vegetariana tiene buena textura, no se desarma.', 'No como carne y la Burger Vegetariana me salvó el almuerzo.'],
    mal: ['La Burger Vegetariana es cara para lo que trae.', 'La Burger Vegetariana llegó un poco seca, le falta salsa.'],
  },
  'Alitas Picantes (12 unidades)': {
    bien: ['Las alitas pican lo justo y llegaron crocantes.', 'Doce alitas bien servidas, perfectas para ver el partido.', 'Las alitas picantes estaban en su punto, volveré a pedirlas.', 'Las alitas con la salsa ranch son un acierto.', 'Las alitas llegaron calientes y nada aceitosas.'],
    mal: ['Las alitas llegaron blandas, se les fue lo crocante.', 'Para ser picantes, las alitas casi no picaban.'],
  },
  'Bucket Individual': {
    bien: ['El Bucket Individual trae la cantidad justa para una persona.', 'El pollo del bucket llegó crocante por fuera y jugoso por dentro.', 'El Bucket Individual es mi pedido fijo de los viernes.', 'Muy bueno el apanado del pollo del bucket.', 'El bucket llegó calientito y con las papas doradas.'],
    mal: ['Las papas del bucket llegaron frías y suaves.', 'Una presa del bucket estaba muy aceitosa.'],
  },
  'Combo Familiar': {
    bien: ['El Combo Familiar alcanzó para cuatro y sobró.', 'Pedimos el Combo Familiar para el cumpleaños de mi mamá y quedamos bien.', 'El Combo Familiar vale cada centavo.', 'El pollo del Combo Familiar llegó recién hecho.', 'Con el Combo Familiar resolvimos la cena del domingo.'],
    mal: ['Al Combo Familiar le pusieron puras alas y piernas pequeñas.', 'Las papas del Combo Familiar no alcanzan para todos.'],
  },
  Nuggets: {
    bien: ['Los nuggets les encantaron a mis hijos.', 'Los nuggets son de pollo de verdad, no de pura masa.', 'Los nuggets con miel mostaza están buenísimos.', 'Llegaron los nuggets doraditos y todavía crocantes.'],
    mal: ['Los nuggets llegaron tibios y un poco duros.', 'Esperaba más nuggets por ese precio.'],
  },
  'Pizza Cuatro Quesos': {
    bien: ['La Cuatro Quesos lleva queso sin miedo, riquísima.', 'La pizza Cuatro Quesos llegó con el queso todavía estirándose.', 'Se siente cada queso en la pizza, no es pura mozzarella.', 'La masa de la Cuatro Quesos es delgada y bien horneada.'],
    mal: ['La Cuatro Quesos llegó con el queso pegado a la tapa.', 'La pizza Cuatro Quesos me pareció demasiado salada.'],
  },
  'Pizza Hawaiana': {
    bien: ['Sé que hay debate, pero la Hawaiana de aquí es excelente.', 'La piña de la Hawaiana se siente fresca, no de lata.', 'La pizza Hawaiana trae buena cantidad de jamón.', 'Pedimos la Hawaiana para la oficina y no quedó ni una porción.'],
    mal: ['La Hawaiana venía con muy poca piña.', 'La masa de la pizza Hawaiana estaba cruda en el centro.'],
  },
  'Pizza Margarita': {
    bien: ['La Margarita es sencilla y muy bien hecha.', 'Se nota la salsa de tomate natural en la pizza Margarita.', 'La albahaca de la Margarita le da el toque.', 'La pizza Margarita llegó caliente y entera.'],
    mal: ['A la Margarita le faltó albahaca y le sobró masa.', 'La pizza Margarita llegó fría en los bordes.'],
  },
  'Pizza Pepperoni': {
    bien: ['La de pepperoni nunca falla.', 'Buen pepperoni, con los bordes tostaditos.', 'La pizza de pepperoni llegó cortada parejo y bien caliente.', 'Con el borde relleno la de pepperoni es otra cosa.', 'Mis amigos quedaron encantados con la pizza de pepperoni.'],
    mal: ['La pizza de pepperoni traía mucha grasa.', 'Conté seis rodajas de pepperoni en toda la pizza.'],
  },
  'Coca Cola 500ml': { bien: ['La cola llegó helada, un detalle que se agradece.'], mal: ['La Coca Cola llegó al clima.'] },
  'Agua 600ml': { bien: ['El agua llegó bien fría.'], mal: ['El agua vino al ambiente.'] },
  'Jugo Natural de Naranja': {
    bien: ['El jugo de naranja se siente recién exprimido.', 'Muy bueno el jugo natural, sin azúcar de más.'],
    mal: ['El jugo de naranja llegó medio derramado.'],
  },
  'Limonada Frozen': {
    bien: ['La Limonada Frozen es perfecta para este calor.', 'La limonada llegó todavía con hielo, bien por el empaque.'],
    mal: ['La Limonada Frozen llegó toda derretida.'],
  },
  'Helado de Vainilla': { bien: ['El helado llegó firme, pensé que se iba a derretir.'], mal: ['El Helado de Vainilla llegó hecho sopa.'] },

  'Chaulafán de pollo': {
    bien: ['El chaulafán viene con bastante pollo y nada grasoso.', 'El mejor chaulafán que he pedido a domicilio.', 'El arroz del chaulafán estaba suelto y con buen sabor a wok.', 'Una porción de chaulafán alcanza para dos si no hay tanta hambre.', 'El chaulafán con huevo frito encima es otro nivel.', 'Pido el chaulafán cada semana y siempre llega igual de bueno.'],
    mal: ['El chaulafán tenía demasiada salsa de soya, salado.', 'Muy poco pollo en el chaulafán esta vez.'],
  },
  'Tallarín salteado mixto': {
    bien: ['El tallarín mixto trae camarón, carne y pollo de verdad.', 'Los tallarines llegaron calientes y no se pegaron.', 'Me gustó que el tallarín tuviera vegetales crocantes.', 'El tallarín salteado tiene un picante suave, muy rico.', 'Buena porción de tallarín, sobró para la noche.'],
    mal: ['Los tallarines llegaron pegados y con mucho aceite.', 'El tallarín mixto casi no traía camarón.'],
  },
  'Arroz con verduras al wok': {
    bien: ['El arroz con verduras es ligero y tiene buen sabor.', 'Las verduras del arroz al wok estaban en su punto, no recocidas.', 'Con el tofu dorado, el arroz al wok queda completo.', 'Muy buena opción sin carne el arroz con verduras.'],
    mal: ['El arroz con verduras estaba desabrido.', 'Muy pocas verduras para llamarse arroz con verduras.'],
  },
  'Rollitos primavera (4 unidades)': {
    bien: ['Los rollitos llegaron crujientes, eso es difícil a domicilio.', 'Los rollitos primavera con la salsa agridulce son adictivos.', 'Buen relleno en los rollitos, no son pura masa.'],
    mal: ['Los rollitos llegaron suaves, les faltó escurrir el aceite.', 'Un rollito venía roto.'],
  },
  'Wantán frito (8 unidades)': {
    bien: ['El wantán frito está perfecto para picar.', 'Los wantanes llegaron doraditos y bien rellenos.', 'Pedí wantán para acompañar y se acabó primero.'],
    mal: ['El wantán traía muy poco relleno.', 'El wantán llegó frío y aceitoso.'],
  },
  'Té frío de jazmín': { bien: ['El té de jazmín es suave y no muy dulce.', 'Muy refrescante el té frío.'], mal: ['El té de jazmín estaba aguado.'] },
  'Agua mineral': { bien: ['El agua mineral llegó helada.'], mal: ['El agua mineral llegó sin gas.'] },

  'Bowl de quinoa y aguacate': {
    bien: ['El bowl de quinoa llena sin sentirse pesado.', 'El aguacate del bowl estaba en su punto exacto.', 'La quinoa bien cocida y el aderezo aparte, como debe ser.', 'El bowl de quinoa y aguacate es mi almuerzo de oficina.', 'Todo fresco en el bowl de quinoa.'],
    mal: ['El aguacate del bowl llegó oscuro.', 'El bowl de quinoa venía con poca quinoa y mucha lechuga.'],
  },
  'Bowl de pollo a la plancha': {
    bien: ['El pollo del bowl estaba jugoso, no seco como en otros lados.', 'El bowl de pollo es completo y no cae pesado.', 'Buenísimo el bowl de pollo, con doble porción es ideal después del gimnasio.', 'El bowl de pollo a la plancha viene muy bien presentado.'],
    mal: ['El pollo del bowl llegó frío y algo seco.', 'El bowl de pollo tenía muy poco aderezo.'],
  },
  'Hamburguesa de lenteja': {
    bien: ['La hamburguesa de lenteja me sorprendió, tiene mucho sabor.', 'No extrañé la carne con la hamburguesa de lenteja.', 'La de lenteja con camote al horno es una gran combinación.', 'La hamburguesa de lenteja llegó firme y calentita.'],
    mal: ['La hamburguesa de lenteja se desarmó al primer mordisco.', 'A la hamburguesa de lenteja le faltaba sal.'],
  },
  'Ensalada de la huerta': {
    bien: ['La ensalada de la huerta llegó fresquísima.', 'Se nota que los vegetales de la ensalada son del día.', 'La ensalada de la huerta con queso fresco es suficiente para una cena.'],
    mal: ['Algunas hojas de la ensalada estaban marchitas.', 'La ensalada de la huerta es pequeña para el precio.'],
  },
  'Ensalada tibia de vegetales': {
    bien: ['La ensalada tibia llegó realmente tibia, buen empaque.', 'Los vegetales de la ensalada tibia tienen buen sabor a parrilla.', 'La ensalada tibia de vegetales es distinta y muy rica.'],
    mal: ['La ensalada tibia llegó fría.', 'Los vegetales de la ensalada tibia estaban muy cocidos.'],
  },
  'Jugo de naranja': { bien: ['El jugo de naranja, natural y sin colar, como me gusta.', 'Rico el jugo, se nota que lo exprimen al momento.'], mal: ['El jugo de naranja estaba ácido.'] },
  'Limonada con hierbabuena': { bien: ['La limonada con hierbabuena es un éxito.', 'La hierbabuena le queda muy bien a la limonada.'], mal: ['La limonada con hierbabuena llegó muy dulce.'] },

  'Ceviche de camarón': {
    bien: ['El ceviche de camarón sabe a playa.', 'El camarón del ceviche bien fresco y de buen tamaño.', 'El ceviche de camarón llegó frío y con el chifle aparte.', 'El juguito del ceviche está perfecto, ni ácido ni dulce.', 'Para el chuchaqui, el ceviche de camarón es una bendición.'],
    mal: ['El ceviche traía camarones muy pequeños.', 'El ceviche de camarón estaba demasiado ácido.'],
  },
  'Ceviche mixto': {
    bien: ['El ceviche mixto trae bastante marisco, no puro caldo.', 'El pulpo del ceviche mixto estaba suave.', 'Muy completo el ceviche mixto, me recordó a Salinas.', 'El ceviche mixto llegó bien frío y sellado.'],
    mal: ['El ceviche mixto traía más cebolla que marisco.', 'El calamar del ceviche mixto estaba duro.'],
  },
  'Ceviche de pescado': {
    bien: ['El pescado del ceviche estaba fresco y bien curtido.', 'El ceviche de pescado es sencillo y muy rico.', 'Buen ceviche de pescado, con el limón justo.'],
    mal: ['El ceviche de pescado traía poco pescado.', 'Al ceviche de pescado le faltaba limón.'],
  },
  'Arroz marinero': {
    bien: ['El arroz marinero viene cargado de concha, camarón y calamar.', 'El arroz marinero llegó caliente y con el maduro perfecto.', 'La porción de arroz marinero es generosa.', 'Tremendo arroz marinero, con buen sabor a refrito.', 'El arroz marinero lo comimos entre dos, felices.'],
    mal: ['El arroz marinero estaba seco.', 'El arroz marinero vino con muy poco marisco.'],
  },
  Encebollado: {
    bien: ['El encebollado con su yuca suave, como debe ser.', 'Buen encebollado, con bastante albacora.', 'El encebollado llegó hirviendo y la cebolla aparte.', 'Un encebollado de estos arregla cualquier mañana.', 'Por ese precio el encebollado es un regalo.'],
    mal: ['El encebollado traía más yuca que pescado.', 'El caldo del encebollado llegó tibio.'],
  },
  Limonada: { bien: ['La limonada va perfecta con el ceviche.', 'Limonada fresca y sin exceso de azúcar.'], mal: ['La limonada sabía más a agua que a limón.'] },

  'Torta húmeda de chocolate': {
    bien: ['La torta de chocolate es húmeda de verdad.', 'La torta con la bola de helado es una locura.', 'La mejor torta de chocolate para el antojo de la noche.', 'El chocolate de la torta es intenso, no empalaga.', 'Pedí la torta para una sorpresa y quedé como un rey.'],
    mal: ['La torta de chocolate estaba un poco seca.', 'La porción de torta es más pequeña que en la foto.'],
  },
  'Tres leches': {
    bien: ['El tres leches está bien remojado y nada pesado.', 'El tres leches me recordó al de mi abuela.', 'Excelente tres leches, llegó frío y bien tapado.', 'El tres leches es suavecito, se deshace.'],
    mal: ['El tres leches llegó volteado dentro del envase.', 'Demasiado dulce el tres leches para mi gusto.'],
  },
  'Helado de vainilla': {
    bien: ['El helado llegó duro, buen trabajo con el empaque.', 'El helado de vainilla con nueces y salsa de chocolate, diez de diez.', 'El helado de vainilla sabe a vainilla de verdad.'],
    mal: ['El helado de vainilla llegó derretido.', 'La bola de helado es muy pequeña.'],
  },
  'Waffle con frutas': {
    bien: ['El waffle llegó tibio y las frutas aparte, muy bien pensado.', 'El waffle con frutas es grande, alcanza para compartir.', 'Las frutas del waffle estaban frescas y dulces.', 'El waffle es crocante por fuera y suave por dentro.'],
    mal: ['El waffle llegó blando por el vapor.', 'El waffle venía con muy poca fruta.'],
  },
  'Café pasado': { bien: ['El café pasado huele y sabe a casa.', 'Buen café, cargado como me gusta.'], mal: ['El café pasado llegó tibio.'] },
  Capuchino: { bien: ['El capuchino llegó con su espuma y todo.', 'El capuchino con canela acompaña muy bien los postres.'], mal: ['El capuchino llegó sin espuma y a medio llenar.'] },
};

/** Frases que valen para cualquier pedido. Una sola palabra también es una reseña. */
const GENERALES = {
  5: ['Todo perfecto, gracias.', 'Excelente servicio, como siempre.', 'Muy recomendado.', 'Todo llegó completo y caliente.', 'Volveré a pedir sin duda.', 'De mis lugares favoritos.', 'Diez de diez.', 'Me encantó todo.', 'La mejor compra de la semana.', 'Superó lo que esperaba.', 'Muy buena sazón.', 'Bien empacado y sin derrames.', 'Riquísimo.', 'Quedé muy contento con el pedido.', 'Porciones generosas y buen precio.', 'Ya es costumbre pedir aquí.', 'Impecable.', 'Gracias por cuidar los detalles.', 'Así da gusto pedir a domicilio.', 'Fui con dudas y me convencieron.', 'Todo fresco y bien preparado.', 'Mi familia feliz.', 'Buenísimo, felicitaciones a la cocina.', 'Calidad pareja en cada pedido.'],
  4: ['Muy bueno, aunque la porción podría ser un poco más grande.', 'Rico, solo faltaron servilletas.', 'Buen sabor y buen precio.', 'Me gustó, volvería a pedir.', 'Bastante bien en general.', 'Todo bien, un poco subido de sal nada más.', 'Buena comida, el empaque se puede mejorar.', 'Cumple con lo que ofrece.', 'Rico y abundante, solo le faltó un poco de salsa.', 'Muy bien, casi perfecto.', 'Buena experiencia.', 'Sabroso, aunque llegó un poquito tibio.', 'Bien, sin quejas importantes.', 'Buen pedido para salir del apuro.', 'Me gustó más que la vez pasada.', 'Correcto todo.'],
  3: ['Está bien, pero he probado mejores.', 'Normal, nada especial.', 'Esperaba un poco más.', 'La comida regular, la atención bien.', 'Ni bueno ni malo.', 'Podría mejorar la presentación.', 'Aceptable por el precio.', 'Esta vez no me convenció tanto.', 'Le falta algo de sabor.', 'Cumplió, sin más.'],
  2: ['No fue lo que esperaba.', 'Esta vez bajaron la calidad.', 'La presentación dejó mucho que desear.', 'Por ese precio esperaba algo mejor.', 'No creo que vuelva a pedir lo mismo.', 'Me quedé con las ganas.'],
  1: ['Mala experiencia, no lo recomiendo.', 'Muy decepcionado con este pedido.', 'No lo volvería a pedir.', 'Botamos la mitad.'],
};

/** Solo si ese pedido tardó. {min}: los minutos que pasaron de verdad. */
const DEMORA = {
  suave: ['Se demoró un poco, pero valió la espera.', 'Llegó más tarde de lo que decía la app, aunque la comida estaba buena.', 'Tardó {min} minutos, por suerte llegó caliente.', 'Lo único malo fue la espera.', 'La entrega demoró, la comida bien.', 'Rico, pero hay que pedir con tiempo.', 'Buen sabor. La hora estimada no se cumplió.', 'Tuve que esperar {min} minutos, lo demás bien.'],
  fuerte: ['Esperé {min} minutos y llegó frío.', 'Demasiada demora, {min} minutos para un pedido sencillo.', 'Dijeron una hora y llegó mucho después.', 'Por la demora ya se me había quitado el hambre.', '{min} minutos de espera, no es aceptable.', 'Llegó tardísimo y nadie avisó.', 'La espera fue eterna, se me pasó la hora de almuerzo.', 'Pasaron {min} minutos desde que pedí. Muy mal.', 'La comida llegó fría por tanta demora.', 'Muy lento todo, tardó {min} minutos.'],
};
/** Solo si llegó antes de la hora estimada. */
const RAPIDO = ['Llegó antes de lo que decía la app.', 'Rapidísimo, en {min} minutos ya estaba en mi puerta.', 'Entrega muy rápida.', 'No esperaba que llegara tan pronto.', 'En {min} minutos, increíble.', 'Volando llegó el pedido.', 'Súper puntuales.', 'Más rápido de lo que pensaba.', 'Tardó solo {min} minutos.', 'Buen tiempo de entrega.'];
/** Solo en los retiros en el local. */
const RETIRO = ['Lo retiré en el local y ya estaba listo.', 'Pasé a retirarlo y no esperé nada.', 'Muy amables al entregarme el pedido en el local.', 'Retiré en el local, atención rápida.', 'Me lo tenían empacado cuando llegué.', 'Conviene retirarlo, sale más barato y al paso.'];

/** Respuestas de los restaurantes. {nombre} y {plato} son los de esa reseña. */
const RESPUESTAS = {
  feliz: ['¡Gracias, {nombre}! Nos alegra mucho que te haya gustado.', 'Gracias por tu reseña, {nombre}. Te esperamos pronto.', '{nombre}, comentarios así nos animan a seguir. ¡Gracias!', 'Qué bueno leerte, {nombre}. Le pasamos el mensaje a la cocina.', '¡Gracias por preferirnos, {nombre}!', 'Nos alegra que disfrutaras el pedido, {nombre}.', '{nombre}, gracias por la confianza de siempre.', 'Gracias, {nombre}. El equipo de cocina se puso contento con tu mensaje.', '¡Un gusto atenderte, {nombre}!', 'Mil gracias, {nombre}. Aquí estaremos para el próximo antojo.'],
  felizPlato: ['¡Gracias, {nombre}! {plato} es de lo que más nos piden.', '{nombre}, qué bueno que te gustó: {plato} sale de la cocina al momento de tu pedido.', 'Gracias, {nombre}. {plato} es una receta que cuidamos mucho.', 'Nos encanta que hayas disfrutado este plato, {nombre}: {plato} es de nuestros favoritos.'],
  regular: ['Gracias por contarnos, {nombre}. Tomamos nota para mejorar.', '{nombre}, agradecemos tu sinceridad. Vamos a revisarlo con la cocina.', 'Gracias por el comentario, {nombre}. La próxima vez esperamos llegar a las cinco estrellas.', 'Lo tendremos en cuenta, {nombre}. Gracias por ayudarnos a mejorar.', '{nombre}, gracias por la observación. Ya la compartimos con el equipo.'],
  mal: ['{nombre}, lamentamos que este pedido no saliera como debía. Ya hablamos con la cocina.', 'Te pedimos disculpas, {nombre}. Revisaremos cómo se preparó tu pedido.', 'Sentimos mucho lo que pasó, {nombre}. No es el nivel que queremos dar.', '{nombre}, tienes razón y te pedimos disculpas. Vamos a corregirlo.', 'Lamentamos la mala experiencia, {nombre}. Esperamos que nos des otra oportunidad.', 'Gracias por avisarnos, {nombre}. Ya lo estamos corrigiendo en la cocina.'],
  demora: ['Te pedimos disculpas por la espera, {nombre}. A esa hora tuvimos más pedidos de lo normal.', '{nombre}, lamentamos la demora. Estamos reforzando la cocina en las horas pico.', 'Tienes razón, {nombre}: tardamos más de lo prometido. Trabajamos para que no se repita.', 'Disculpa la demora, {nombre}. Ya ajustamos los tiempos que mostramos en la app.', '{nombre}, sentimos la espera. Gracias por tu paciencia.', 'Lamentamos haberte hecho esperar, {nombre}. Estamos sumando manos en la cocina.'],
};

/**
 * Reclamos. Cada uno se usa una vez. "de": qué tiene que traer el pedido para que tenga sentido (extra, bebida, varios
 * platos, dos o más unidades, entrega en la entrada o de noche). {plato} es siempre uno de ese pedido, {extra} un extra que se pagó, {otro} otro plato.
 * "parte": cuánto se compensa, como fracción de lo que costó ese plato.
 */
const RECLAMOS = [
  { type: 'missing', de: 'extra', texto: 'Pagué el extra de "{extra}" en {plato} y no vino.', estado: 'approved', respuesta: 'Confirmamos con el restaurante que el extra no se incluyó. Te lo compensamos.', parte: 0.3 },
  { type: 'missing', de: 'bebida', texto: 'No llegó la bebida: pedí {plato} y en la funda no estaba.', estado: 'approved', respuesta: 'El restaurante confirmó que la bebida se quedó en el local. Disculpa las molestias.', parte: 1 },
  { type: 'missing', de: 'varios', texto: 'Falta {plato}. Llegó lo demás, pero eso no estaba en la funda.', estado: 'approved', respuesta: 'Revisamos el pedido con el restaurante y tienes razón. Aquí tienes el valor de lo que faltó.', parte: 1 },
  { type: 'wrong', de: 'noche', texto: 'Pedí {plato} y me trajeron otra cosa. Igual lo comimos porque ya era tarde.', estado: 'approved', respuesta: 'Se cruzaron dos pedidos a la misma hora. Lamentamos la confusión.', parte: 0.6 },
  { type: 'quality', de: 'plato', texto: 'El empaque de {plato} llegó abierto y la comida fría, no la pudimos comer.', estado: 'approved', respuesta: 'Sentimos lo ocurrido. Ya avisamos al restaurante y te compensamos ese plato.', parte: 1 },
  { type: 'missing', de: 'unidades', texto: 'Pedí {cantidad} de {plato} y llegó una menos.', estado: 'approved', respuesta: 'El restaurante confirmó el error al empacar. Te compensamos la unidad que faltó.', parte: 0.5 },
  { type: 'quality', de: 'plato', texto: 'El sabor de {plato} estaba raro, preferimos no comerlo.', estado: 'approved', respuesta: 'Gracias por avisar. El restaurante revisó ese lote y te compensamos el plato.', parte: 1 },
  { type: 'wrong', de: 'extra', texto: 'Pedí {plato} con "{extra}" y llegó sin eso, venía con otra cosa.', estado: 'approved', respuesta: 'Tienes razón, el extra que se puso no era el tuyo. Disculpa.', parte: 0.3 },
  { type: 'other', de: 'plato', texto: 'Se derramó todo dentro de la funda y el envase de {plato} llegó aplastado.', estado: 'approved', respuesta: 'Lamentamos cómo llegó. Ya pedimos al restaurante que mejore el empaque.', parte: 0.7 },
  { type: 'quality', de: 'plato', texto: 'No me gustó el sabor de {plato}, esperaba otra cosa.', estado: 'rejected', respuesta: 'Sentimos que no fuera de tu agrado. El plato se preparó como dice el menú, así que no podemos compensarlo.' },
  { type: 'other', de: 'entrada', texto: 'El repartidor no quiso subir hasta mi piso con {plato}.', estado: 'rejected', respuesta: 'En ese pedido se eligió salir a recibirlo afuera. Puedes cambiar esa opción al pagar.' },
  { type: 'missing', de: 'plato', texto: 'No me pusieron salsas con {plato}.', estado: 'rejected', respuesta: 'El plato viene con la salsa que indica el menú. Las adicionales no están incluidas.' },
  { type: 'quality', de: 'plato', texto: 'La porción de {plato} es más pequeña que en la foto.', estado: 'rejected', respuesta: 'El restaurante confirmó que se sirvió la porción completa. La foto es una referencia del plato.' },
  { type: 'missing', de: 'varios', texto: 'En la funda no venía {plato}, y sí me lo cobraron.', estado: 'open' },
  { type: 'quality', de: 'plato', texto: 'El envase de {plato} llegó abierto y la comida fría. Tengo la foto si la necesitan.', estado: 'open' },
  { type: 'wrong', de: 'varios', texto: 'Cambiaron {plato} por otro plato que no pedí. Lo demás llegó bien.', estado: 'open' },
];
/** El del cliente de demostración: aprobado, con su cupón sin usar. */
const RECLAMO_DEL_CLIENTE = { type: 'missing', texto: 'Llegó todo menos {plato}. Revisé bien la funda y no estaba.', respuesta: 'Confirmamos con el restaurante que se quedó en el local. Aquí tienes un cupón por su valor. ¡Gracias por avisar!', parte: 1 };

/** Reseña de un pedido con reclamo, según lo que pasó. */
const CON_PROBLEMA = {
  missing: ['Faltó una parte de mi pedido.', 'Llegó incompleto, revisen antes de enviar.', 'Se olvidaron de algo que sí pagué.', 'Buen sabor, pero faltaba algo en la funda.', 'Tuve que reportar que faltaba algo.'],
  wrong: ['Se equivocaron en mi pedido.', 'Me llegó algo distinto a lo que pedí.', 'Hubo una confusión con el pedido.'],
  quality: ['La comida no llegó como debía.', 'Esta vez no me gustó cómo llegó.', 'No quedé conforme con uno de los platos.', 'Algo no estaba bien con el plato.'],
  other: ['Hubo un problema con la entrega.', 'El pedido no llegó en buenas condiciones.', 'Tuve un inconveniente al recibirlo.'],
};

const RECHAZOS = ['Se nos terminó un ingrediente de tu pedido', 'La cocina está al límite y no llegaríamos a tiempo', 'Tuvimos un corte de luz en el local', 'No nos queda uno de los platos que pediste'];
const INSTRUCCIONES = ['Por favor sin cebolla', 'Que venga bien caliente', 'Agregar servilletas', 'Con cubiertos, por favor', 'Es para una sorpresa, no llamar antes', 'Sin picante, es para niños', 'La salsa aparte, por favor', 'Partir a la mitad'];
const EN_LA_ENTREGA = ['Llamar al llegar', 'El timbre no funciona, dar un silbido', 'Entregar al guardia', 'Hay perro, espero afuera', 'Tocar la puerta, el bebé duerme', 'Estoy en la planta baja'];

/**
 * Lo que tiene que ser verdad para poder decir una frase. c: { hora, dia (0 es domingo), previos, extras }, donde "previos"
 * son los pedidos anteriores de esa persona a ese restaurante, y "extras", los nombres de los extras de este pedido.
 */
const con = (extra) => (c) => c.extras.some((x) => extra.test(x));
const CONDICIONES = [
  [/almuerzo|oficina/, (c) => c.hora >= 11 && c.hora < 16],
  [/para la noche/, (c) => c.hora < 17],
  [/domingo/, (c) => c.dia === 0 && c.hora >= 18], [/cena/, (c) => c.hora >= 18], [/viernes/, (c) => c.dia === 5 && c.previos >= 3],
  [/mañana|chuchaqui/, (c) => c.hora < 13],
  [/siempre|costumbre|cada semana|cada pedido|favoritos|vez pasada|esta vez|mi pedido fijo|bajaron la calidad|es mi almuerzo/i, (c) => c.previos >= 2],
  [/Fui con dudas|me sorprendió|la próxima vez esperamos/, (c) => c.previos === 0],
  [/huevo frito/, con(/Huevo frito/)], [/tofu/, con(/Tofu/)], [/borde relleno/, con(/Borde/)], [/miel mostaza|salsa ranch|salsa agridulce/, con(/Salsa/)],
  [/doble porción/, con(/Doble pollo/)], [/camote/, con(/Camote/)], [/queso fresco/, con(/Queso fresco/)], [/maduro/, con(/Maduro/)],
  [/bola de helado es una/, con(/helado/)], [/nueces/, con(/Nueces|chocolate/)], [/canela/, con(/Canela/)],
];
const esVerdad = (frase, contexto) => CONDICIONES.every(([dice, vale]) => !dice.test(frase) || vale(contexto));

module.exports = {
  DE_PLATOS, GENERALES, DEMORA, RAPIDO, RETIRO, RESPUESTAS, RECLAMOS, RECLAMO_DEL_CLIENTE, CON_PROBLEMA, RECHAZOS, INSTRUCCIONES, EN_LA_ENTREGA, esVerdad,
};
