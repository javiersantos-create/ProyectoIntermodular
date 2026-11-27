export interface Question {
  id: string;
  text: string;
  category: string;
  options: string[];
  correctIndex: number;
}

// Banco provisional de demostración, no las 1.000 preguntas finales.
export const questions: Question[] = [
  { id: 'geo-1', category: 'Geografía', text: '¿Cuál es la capital de Francia?', options: ['Roma', 'París', 'Lisboa', 'Berlín'], correctIndex: 1 },
  { id: 'sci-1', category: 'Ciencias', text: '¿Qué planeta es conocido como el planeta rojo?', options: ['Marte', 'Venus', 'Júpiter', 'Neptuno'], correctIndex: 0 },
  { id: 'hist-1', category: 'Historia', text: '¿En qué continente nació el Imperio romano?', options: ['Asia', 'América', 'Europa', 'Oceanía'], correctIndex: 2 },
  { id: 'lit-1', category: 'Literatura y Lengua', text: '¿Quién escribió Don Quijote de la Mancha?', options: ['Cervantes', 'Lorca', 'Galdós', 'Machado'], correctIndex: 0 },
  { id: 'art-1', category: 'Arte y Música', text: '¿Cuántas cuerdas tiene una guitarra clásica?', options: ['Cuatro', 'Cinco', 'Seis', 'Ocho'], correctIndex: 2 },
  { id: 'sport-1', category: 'Deportes y Cultura', text: '¿Con qué deporte se relaciona Wimbledon?', options: ['Tenis', 'Fútbol', 'Baloncesto', 'Natación'], correctIndex: 0 },
  { id: 'phil-1', category: 'Filosofía y Pensamiento', text: '¿Quién fue maestro de Platón?', options: ['Sócrates', 'Descartes', 'Kant', 'Nietzsche'], correctIndex: 0 },
  { id: 'eco-1', category: 'Economía y Política', text: '¿Qué moneda se usa en España?', options: ['Dólar', 'Yen', 'Libra', 'Euro'], correctIndex: 3 },
];
