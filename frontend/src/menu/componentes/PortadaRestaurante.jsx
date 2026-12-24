const EMOJIS = [[/r[aá]pida/i, '🍔'], [/asi[aá]tica/i, '🍜'], [/saludable/i, '🥗'], [/cevich|marisc/i, '🍤'], [/postre|caf[eé]/i, '🍰'], [/pizza/i, '🍕']];

/** La imagen del restaurante. Si no tiene, un emoji de su tipo de comida sobre el color de la marca. */
function PortadaRestaurante({ restaurante: { image_url: imagen, name, cuisine } }) {
  if (imagen) return <img src={imagen} alt={name} className="restaurant-image" />;
  return <div className="restaurant-image restaurant-image-generic" aria-hidden="true">{EMOJIS.find(([tipo]) => tipo.test(cuisine ?? ''))?.[1] ?? '🍽️'}</div>;
}

export default PortadaRestaurante;
