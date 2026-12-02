/* =====================================================================
   COSTA SERRANA · DATOS EDITABLES
   ---------------------------------------------------------------------
   Este es el único archivo que necesitas tocar para actualizar
   disponibilidad, precios, contacto y textos.

   ESTADOS:   'disponible' | 'reservado' | 'vendido'
   Unidades:  'T1-1205' = Torre 1, apartamento 1205 (piso 12, posición 05)
              'T2-0803' = Torre 2, apartamento 803  (piso 8,  posición 03)
   ===================================================================== */

window.COSTA_SERRANA = {

  proyecto: {
    nombre: 'Costa Serrana',
    lema: 'Entre la Sierra Nevada y el Mar Caribe',
    ciudad: 'Santa Marta, Colombia',
    sector: 'Bello Horizonte',
    direccion: 'Cra 4 #116 – 297, Bello Horizonte',
    precioDesde: 358000000,           // COP
    whatsapp: '573233491989',
    constructora: 'Constructora Campos Saab',
    certificacion: 'Certificación EDGE · hasta 20% de ahorro en energía',
    cercanias: [
      ['Playa Bello Horizonte', '10 min'],
      ['Aeropuerto Simón Bolívar', '10 min'],
      ['C.C. Zazué Plaza', '5 min'],
      ['El Rodadero', '15 min'],
    ],
  },

  /* true = si una unidad no está en "estados", se le asigna un estado
     de EJEMPLO y la página muestra el aviso "Disponibilidad de ejemplo".
     Cuando cargues la disponibilidad real, ponlo en false. */
  disponibilidadDeEjemplo: true,

  /* Disponibilidad real (sobrescribe la de ejemplo). Ejemplos: */
  estados: {
    // 'T1-1205': 'vendido',
    // 'T1-1501': 'reservado',
    // 'T2-0803': 'disponible',
  },

  /* Precios por unidad (opcional). Si no hay, se muestra "Consultar". */
  precios: {
    // 'T1-1205': 412000000,
  },

  /* ------------------------------------------------------------------
     TIPOLOGÍAS
     Torre 1: áreas tomadas del plano arquitectónico PISO 3 (Rev. 6).
     Torre 2: áreas de la página costaserrana.co (no hay plano aún).
     plantilla = recorrido interior: 'suite' | 'unaAlcoba' | 'dosAlcobas'
     ------------------------------------------------------------------ */
  tipos: {
    'T1-A':  { torre: 1, tipo: 'A',  nombre: 'Aparta-suite Tipo A',  alcobas: 2, banos: 2, plantilla: 'dosAlcobas', plano: 'assets/planos/T1-A.webp',
               espacios: ['Alcoba principal con baño privado', 'Alcoba auxiliar', 'Baño social', 'Sala', 'Cocina', 'Zona de labores', 'Balcón con espacio de hidromasaje'] },
    'T1-B':  { torre: 1, tipo: 'B',  nombre: 'Aparta-suite Tipo B',  alcobas: 1, banos: 1, plantilla: 'suite', plano: 'assets/planos/T1-B1.webp',
               espacios: ['Alcoba', 'Cocineta', 'Baño', 'Ropas', 'Balcón cubierto con espacio de hidromasaje'] },
    'T1-C':  { torre: 1, tipo: 'C',  nombre: 'Aparta-suite Tipo C',  alcobas: 1, banos: 2, plantilla: 'unaAlcoba', plano: 'assets/planos/T1-C1.webp',
               espacios: ['Alcoba', 'Sala', 'Cocina', 'Baño 1', 'Baño 2', 'Ropas', 'Balcón cubierto con espacio de hidromasaje'] },
    'T1-C1': { torre: 1, tipo: 'C1', nombre: 'Aparta-suite Tipo C1', alcobas: 1, banos: 2, plantilla: 'unaAlcoba', plano: 'assets/planos/T1-C1.webp',
               espacios: ['Alcoba', 'Sala', 'Cocina', 'Baño 1', 'Baño 2', 'Espacio disponible', 'Balcón cubierto con espacio de hidromasaje'] },
    'T1-D1': { torre: 1, tipo: 'D1', nombre: 'Aparta-suite Tipo D1', alcobas: 1, banos: 1, plantilla: 'unaAlcoba', plano: 'assets/planos/T1-D1.webp',
               espacios: ['Alcoba', 'Salón', 'Cocineta', 'Baño', 'Ropas', 'Balcón cubierto'] },
    'T1-D2': { torre: 1, tipo: 'D2', nombre: 'Aparta-suite Tipo D2', alcobas: 2, banos: 2, plantilla: 'dosAlcobas', plano: null,
               espacios: ['Alcoba 1', 'Alcoba 2', 'Baño 1', 'Baño 2', 'Sala', 'Cocineta', 'Ropas', 'Balcón con espacio de hidromasaje'] },

    'T2-A':  { torre: 2, tipo: 'A',  nombre: 'Apartamento Tipo A',  area: 53.20, alcobas: 2, banos: 2, plantilla: 'dosAlcobas', plano: 'assets/planos/T2-A.webp',
               espacios: ['Habitación principal con baño privado', 'Habitación auxiliar', 'Baño social', 'Cocina con zona de labores', 'Sala', 'Balcón con jacuzzi'] },
    'T2-B':  { torre: 2, tipo: 'B',  nombre: 'Aparta-suite Tipo B',  area: 32.04, alcobas: 1, banos: 1, plantilla: 'suite', plano: 'assets/planos/T2-B.webp',
               espacios: ['Sala-dormitorio', 'Baño', 'Cocina', 'Balcón con jacuzzi'] },
    'T2-B1': { torre: 2, tipo: 'B1', nombre: 'Aparta-suite Tipo B1', area: 31.57, alcobas: 1, banos: 1, plantilla: 'suite', plano: 'assets/planos/T2-B1.webp',
               espacios: ['Sala-dormitorio', 'Baño', 'Cocina', 'Balcón con jacuzzi'] },
    'T2-C':  { torre: 2, tipo: 'C',  nombre: 'Apartamento Tipo C',  area: 65.53, alcobas: 2, banos: 2, plantilla: 'dosAlcobas', plano: 'assets/planos/T2-C.webp', lockoff: true,
               espacios: ['Habitación principal con baño privado', 'Habitación auxiliar', 'Baño social', 'Cocina', 'Zona de labores', 'Sala', 'Balcón con jacuzzi'] },
    'T2-C1': { torre: 2, tipo: 'C1', nombre: 'Apartamento Tipo C1', area: 65.65, alcobas: 2, banos: 2, plantilla: 'dosAlcobas', plano: 'assets/planos/T2-C1.webp',
               espacios: ['Habitación principal con baño privado', 'Habitación auxiliar', 'Baño social', 'Cocina', 'Zona de labores', 'Sala', 'Balcón con jacuzzi'] },
    'T2-D':  { torre: 2, tipo: 'D',  nombre: 'Apartamento Tipo D',  area: 31.57, alcobas: 1, banos: 1, plantilla: 'suite', plano: 'assets/planos/T2-D.webp',
               espacios: ['Sala-dormitorio', 'Baño', 'Cocina', 'Balcón con jacuzzi'] },
    'T2-D1': { torre: 2, tipo: 'D1', nombre: 'Aparta-suite Tipo D1', area: 32.04, alcobas: 1, banos: 1, plantilla: 'suite', plano: 'assets/planos/T2-D1.webp',
               espacios: ['Sala-dormitorio', 'Baño', 'Cocina', 'Balcón con jacuzzi'] },
    'T2-E':  { torre: 2, tipo: 'E',  nombre: 'Apartamento Tipo E',  area: 53.45, alcobas: 1, banos: 2, plantilla: 'unaAlcoba', plano: 'assets/planos/T2-E.webp',
               espacios: ['Habitación principal con baño privado', 'Baño social', 'Cocina con zona de labores', 'Sala', 'Balcón con jacuzzi'] },
  },

  /* Áreas por posición en la Torre 1 (planta típica, plano Piso 3) */
  areasT1: {
    '01': { tipo: 'T1-A',  construida: 91.13, privada: 60.40, terraza: 21.78 },
    '02': { tipo: 'T1-B',  construida: 35.80, privada: 23.87, terraza: 7.76 },
    '03': { tipo: 'T1-B',  construida: 35.80, privada: 23.50, terraza: 8.52 },
    '04': { tipo: 'T1-B',  construida: 35.90, privada: 23.29, terraza: 7.87 },
    '05': { tipo: 'T1-C1', construida: 58.63, privada: 42.37, terraza: 9.39 },
    '06': { tipo: 'T1-C',  construida: 58.86, privada: 38.12, terraza: 14.41 },
    '07': { tipo: 'T1-B',  construida: 35.80, privada: 24.63, terraza: 7.96 },
    '08': { tipo: 'T1-B',  construida: 35.90, privada: 24.25, terraza: 8.19 },
    '09': { tipo: 'T1-B',  construida: 35.90, privada: 24.73, terraza: 7.71 },
    '10': { tipo: 'T1-D1', construida: 43.28, privada: 35.37, terraza: 3.20 },
    '11': { tipo: 'T1-D2', construida: 69.73, privada: 49.20, terraza: 13.40 },
  },

  /* Amenidades por piso (de costaserrana.co/amenidades) */
  amenidades: {
    1: {
      sotano: ['Parqueaderos'],
      1:  ['Lobby y recepción', 'Cafetería', 'Zona para mascotas'],
      2:  ['Piscinas tipo playa', 'Zonas húmedas y spa', 'Playground'],
      21: ['Coworking', 'Gimnasio', 'Cafetería', 'Salas lounge'],
    },
    2: {
      sotano: ['Lockers y depósitos'],
      1:  ['Parqueaderos', 'Cancha de pádel'],
      2:  ['Piscina central con zona de agua para niños', 'Salón de juegos', 'Teatrino', 'Salón de eventos', 'Zona de niños'],
      23: ['Coworking', 'Gimnasio con zona exterior', 'Skybar'],
    },
  },

  /* Fotos reales por amenidad (carpeta assets/fotos) */
  fotos: {
    1: { 1: ['acceso', 'lobby', 'cafeteria', 'restaurante'], 2: ['piscina-deck', 'piscina-a', 'spa'], 21: ['terraza', 'coworking', 'cowork-sala', 'gimnasio'] },
    2: { 1: ['acceso', 'lobby'], 2: ['piscina-central', 'piscina-b', 'sala-juegos', 'teatrino'], 23: ['terraza', 'gimnasio', 'coworking'] },
  },

  /* ------------------------------------------------------------------
     PORTADA: render oficial nocturno de las dos torres (vista desde la vía)
     + mapa de pisos trazado sobre el render (cada píxel sabe su torre y piso).
     ------------------------------------------------------------------ */
  portada: {
    imagen:  { grande: 'assets/render/oficial/torres-noche-2560.webp', movil: 'assets/render/oficial/torres-noche-1280.webp' },
    mapa:    { grande: 'assets/render/oficial/pisos-2560.png',          movil: 'assets/render/oficial/pisos-1280.png' },
    meta:    'assets/render/oficial/pisos.json',
    // fracción horizontal del centro de las torres (para encuadrar en celular)
    centroX: 0.535,
    // portada viva: la foto se vuelve una toma de atardecer en movimiento (false = foto fija como antes)
    viva: true,
    vida: {
      nubes: true,       // nubes altas, finas y muy lentas (solo en el cielo)
      estrellas: true,   // pocas estrellas tenues arriba, donde el cielo ya oscureció
      ventanas: true,    // apartamentos habitados: luces que respiran y se apagan/encienden de vez en cuando
      palmas: true,      // brisa en palmas y setos
      trafico: true,     // carros que pasan por la avenida (luces con exposición larga)
      letrero: true,     // el letrero vertical respira levemente
      atmosfera: true,   // destello de luces, bruma baja y grano fino de película
      camara: true,      // la cámara nunca está del todo quieta (deriva lenta + paralaje con el cursor)
    },
    // clip ambiental (cámara fija, mismo encuadre): cielo, palmas y avenida salen del vídeo; las torres, de la foto nítida.
    // Si falta, el navegador lo bloquea o hay movimiento reducido / ahorro de datos, se usa la versión procedural.
    video: { src: 'assets/video/portada.mp4' },
  },

  /* Pisos por torre (fuente: costaserrana.co). La franja superior del render
     corresponde al rooftop; si la constructora confirma otro conteo, cámbialo aquí. */
  torres: {
    1: { nombre: 'Torre 1', etapa: 'Etapa 1', pisos: 21, rooftop: 21, desde: 3, hasta: 20 },
    2: { nombre: 'Torre 2', etapa: 'Etapa 2', pisos: 23, rooftop: 23, desde: 3, hasta: 22 },
  },

  /* Recorridos 360° oficiales (toursvirtuales.co) por tipología */
  tours360: {
    'T1-A': 't1-a-91', 'T1-B': 't1-b-35', 'T1-C': 't1-c-58', 'T1-C1': 't1-c-58',
    'T2-A': 't2-59', 'T2-E': 't2-53', 'T2-C': 't2-65', 'T2-C1': 't2-65',
    'T2-B': 't2-31', 'T2-B1': 't2-31', 'T2-D': 't2-31', 'T2-D1': 't2-31',
  },
  /* Vista aérea real del lote (dron 360°) */
  aereo360: 'aereo',

  /* Videos de vuelo (Higgsfield / Kling). Cuando existan, ponlos aquí y la web
     los usa automáticamente en las transiciones; si no, usa la animación propia. */
  videos: {
    // entrada: 'assets/video/entrada-torre1.mp4',
  },

  /* El "penthouse" al que lleva el botón Subir al penthouse */
  penthouse: 'T1-2001',

  /* Vista "Ver plano" de la Torre 1: sale del PDF arquitectónico marcado CONFIDENCIAL; pon false para ocultarla. */
  planoOriginal: true,

  apartamentoModelo: ['modelo-sala', 'modelo-1', 'modelo-2', 'modelo-3', 'balcon-jacuzzi'],
};
