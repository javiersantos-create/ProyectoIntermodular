export interface Question {
  id: string;
  text: string;
  category: string;
  difficulty: number;
  options: string[];
  correctIndex: number;
}

// Banco provisional: 8 categorías, 5 niveles y una alternativa adicional en el nivel 5.
// Las preguntas deberán revisarse y ampliarse antes de una entrega pública.
export const questions: Question[] = [
  { id: 'geo-1', category: 'Geografía', difficulty: 1, text: '¿Cuál es la capital de Francia?', options: ['Roma', 'París', 'Lisboa', 'Berlín'], correctIndex: 1 },
  { id: 'sci-1', category: 'Ciencias', difficulty: 1, text: '¿Qué planeta es conocido como el planeta rojo?', options: ['Marte', 'Venus', 'Júpiter', 'Neptuno'], correctIndex: 0 },
  { id: 'hist-1', category: 'Historia', difficulty: 1, text: '¿En qué continente nació el Imperio romano?', options: ['Asia', 'América', 'Europa', 'Oceanía'], correctIndex: 2 },
  { id: 'lit-1', category: 'Literatura y Lengua', difficulty: 1, text: '¿Quién escribió Don Quijote de la Mancha?', options: ['Cervantes', 'Lorca', 'Galdós', 'Machado'], correctIndex: 0 },
  { id: 'art-1', category: 'Arte y Música', difficulty: 1, text: '¿Cuántas cuerdas tiene una guitarra clásica?', options: ['Cuatro', 'Cinco', 'Seis', 'Ocho'], correctIndex: 2 },
  { id: 'sport-1', category: 'Deportes y Cultura', difficulty: 1, text: '¿Con qué deporte se relaciona Wimbledon?', options: ['Tenis', 'Fútbol', 'Baloncesto', 'Natación'], correctIndex: 0 },
  { id: 'phil-1', category: 'Filosofía y Pensamiento', difficulty: 1, text: '¿Quién fue maestro de Platón?', options: ['Sócrates', 'Descartes', 'Kant', 'Nietzsche'], correctIndex: 0 },
  { id: 'eco-1', category: 'Economía y Política', difficulty: 1, text: '¿Qué moneda se usa en España?', options: ['Dólar', 'Yen', 'Libra', 'Euro'], correctIndex: 3 },
  { id: 'geo-2', category: 'Geografía', difficulty: 2, text: '¿Cuál es la capital de Portugal?', options: ['Lisboa', 'Oporto', 'Madrid', 'Bruselas'], correctIndex: 0 },
  { id: 'geo-3', category: 'Geografía', difficulty: 3, text: '¿Qué cordillera separa España y Francia?', options: ['Alpes', 'Pirineos', 'Andes', 'Himalaya'], correctIndex: 1 },
  { id: 'geo-4', category: 'Geografía', difficulty: 4, text: '¿En qué mar desemboca el Danubio?', options: ['Mar Negro', 'Mar Rojo', 'Mar Báltico', 'Mar del Norte'], correctIndex: 0 },
  { id: 'geo-5a', category: 'Geografía', difficulty: 5, text: '¿Cuál es la capital de Mongolia?', options: ['Taskent', 'Ulán Bator', 'Katmandú', 'Biskek'], correctIndex: 1 },
  { id: 'geo-5b', category: 'Geografía', difficulty: 5, text: '¿Qué río atraviesa Budapest?', options: ['Rin', 'Danubio', 'Sena', 'Po'], correctIndex: 1 },
  { id: 'sci-2', category: 'Ciencias', difficulty: 2, text: '¿Cuál es la fórmula química del agua?', options: ['CO₂', 'H₂O', 'O₂', 'NaCl'], correctIndex: 1 },
  { id: 'sci-3', category: 'Ciencias', difficulty: 3, text: '¿Qué órgano bombea la sangre?', options: ['Pulmón', 'Corazón', 'Hígado', 'Riñón'], correctIndex: 1 },
  { id: 'sci-4', category: 'Ciencias', difficulty: 4, text: '¿Qué partícula tiene carga negativa?', options: ['Protón', 'Neutrón', 'Electrón', 'Fotón'], correctIndex: 2 },
  { id: 'sci-5a', category: 'Ciencias', difficulty: 5, text: '¿Qué elemento tiene el símbolo W?', options: ['Wolframio', 'Hierro', 'Potasio', 'Oro'], correctIndex: 0 },
  { id: 'sci-5b', category: 'Ciencias', difficulty: 5, text: '¿Qué unidad mide la resistencia eléctrica?', options: ['Vatio', 'Ohmio', 'Amperio', 'Julio'], correctIndex: 1 },
  { id: 'hist-2', category: 'Historia', difficulty: 2, text: '¿En qué año llegó Colón a América?', options: ['1492', '1512', '1789', '1812'], correctIndex: 0 },
  { id: 'hist-3', category: 'Historia', difficulty: 3, text: '¿En qué año cayó el muro de Berlín?', options: ['1961', '1975', '1989', '2001'], correctIndex: 2 },
  { id: 'hist-4', category: 'Historia', difficulty: 4, text: '¿En qué año comenzó la Revolución francesa?', options: ['1492', '1648', '1789', '1914'], correctIndex: 2 },
  { id: 'hist-5a', category: 'Historia', difficulty: 5, text: '¿En qué año se firmó la Carta Magna inglesa?', options: ['1066', '1215', '1492', '1688'], correctIndex: 1 },
  { id: 'hist-5b', category: 'Historia', difficulty: 5, text: '¿En qué año cayó Constantinopla ante los otomanos?', options: ['1204', '1453', '1492', '1517'], correctIndex: 1 },
  { id: 'lit-2', category: 'Literatura y Lengua', difficulty: 2, text: '¿Qué palabra es un verbo?', options: ['Correr', 'Azul', 'Mesa', 'Rápido'], correctIndex: 0 },
  { id: 'lit-3', category: 'Literatura y Lengua', difficulty: 3, text: '¿Quién escribió La casa de Bernarda Alba?', options: ['Lorca', 'Cervantes', 'Unamuno', 'Quevedo'], correctIndex: 0 },
  { id: 'lit-4', category: 'Literatura y Lengua', difficulty: 4, text: '¿Cuántos versos tiene un soneto clásico?', options: ['Ocho', 'Diez', 'Catorce', 'Veinte'], correctIndex: 2 },
  { id: 'lit-5a', category: 'Literatura y Lengua', difficulty: 5, text: '¿Qué figura repite sonidos semejantes?', options: ['Aliteración', 'Hipérbole', 'Antítesis', 'Metonimia'], correctIndex: 0 },
  { id: 'lit-5b', category: 'Literatura y Lengua', difficulty: 5, text: '¿Quién escribió Luces de bohemia?', options: ['Valle-Inclán', 'Machado', 'Bécquer', 'Galdós'], correctIndex: 0 },
  { id: 'art-2', category: 'Arte y Música', difficulty: 2, text: '¿Quién pintó la Mona Lisa?', options: ['Dalí', 'Leonardo da Vinci', 'Picasso', 'Goya'], correctIndex: 1 },
  { id: 'art-3', category: 'Arte y Música', difficulty: 3, text: '¿Qué familia instrumental incluye el violín?', options: ['Cuerda', 'Viento metal', 'Percusión', 'Viento madera'], correctIndex: 0 },
  { id: 'art-4', category: 'Arte y Música', difficulty: 4, text: '¿Quién pintó Las meninas?', options: ['Velázquez', 'El Greco', 'Sorolla', 'Miró'], correctIndex: 0 },
  { id: 'art-5a', category: 'Arte y Música', difficulty: 5, text: '¿Quién compuso Las cuatro estaciones?', options: ['Mozart', 'Vivaldi', 'Chopin', 'Bach'], correctIndex: 1 },
  { id: 'art-5b', category: 'Arte y Música', difficulty: 5, text: '¿Quién esculpió el David de mármol renacentista?', options: ['Miguel Ángel', 'Rodin', 'Bernini', 'Canova'], correctIndex: 0 },
  { id: 'sport-2', category: 'Deportes y Cultura', difficulty: 2, text: '¿Cuántos jugadores tiene un equipo de fútbol en el campo?', options: ['Nueve', 'Diez', 'Once', 'Doce'], correctIndex: 2 },
  { id: 'sport-3', category: 'Deportes y Cultura', difficulty: 3, text: '¿En qué deporte se usa un volante?', options: ['Bádminton', 'Tenis', 'Béisbol', 'Golf'], correctIndex: 0 },
  { id: 'sport-4', category: 'Deportes y Cultura', difficulty: 4, text: '¿Cuántos anillos tiene el símbolo olímpico?', options: ['Tres', 'Cuatro', 'Cinco', 'Seis'], correctIndex: 2 },
  { id: 'sport-5a', category: 'Deportes y Cultura', difficulty: 5, text: '¿En qué país nació el judo?', options: ['Japón', 'China', 'India', 'Tailandia'], correctIndex: 0 },
  { id: 'sport-5b', category: 'Deportes y Cultura', difficulty: 5, text: '¿Cuántas casillas tiene un tablero de ajedrez?', options: ['36', '49', '64', '81'], correctIndex: 2 },
  { id: 'phil-2', category: 'Filosofía y Pensamiento', difficulty: 2, text: '¿Quién fue discípulo de Sócrates?', options: ['Platón', 'Nietzsche', 'Descartes', 'Kant'], correctIndex: 0 },
  { id: 'phil-3', category: 'Filosofía y Pensamiento', difficulty: 3, text: '¿Quién escribió «Pienso, luego existo»?', options: ['Descartes', 'Aristóteles', 'Sócrates', 'Confucio'], correctIndex: 0 },
  { id: 'phil-4', category: 'Filosofía y Pensamiento', difficulty: 4, text: '¿Quién escribió La República?', options: ['Platón', 'Séneca', 'Kant', 'Hume'], correctIndex: 0 },
  { id: 'phil-5a', category: 'Filosofía y Pensamiento', difficulty: 5, text: '¿Quién formuló el imperativo categórico?', options: ['Kant', 'Marx', 'Hume', 'Epicuro'], correctIndex: 0 },
  { id: 'phil-5b', category: 'Filosofía y Pensamiento', difficulty: 5, text: '¿Qué filósofo fue maestro de Alejandro Magno?', options: ['Aristóteles', 'Sócrates', 'Epicuro', 'Diógenes'], correctIndex: 0 },
  { id: 'eco-2', category: 'Economía y Política', difficulty: 2, text: '¿Cómo se llama el dinero que se paga por un préstamo?', options: ['Interés', 'Salario', 'Factura', 'Ahorro'], correctIndex: 0 },
  { id: 'eco-3', category: 'Economía y Política', difficulty: 3, text: '¿Qué significa PIB?', options: ['Producto Interior Bruto', 'Precio Internacional Básico', 'Pago Interno Bancario', 'Producto Individual Base'], correctIndex: 0 },
  { id: 'eco-4', category: 'Economía y Política', difficulty: 4, text: '¿Qué poder del Estado interpreta las leyes?', options: ['Judicial', 'Ejecutivo', 'Legislativo', 'Municipal'], correctIndex: 0 },
  { id: 'eco-5a', category: 'Economía y Política', difficulty: 5, text: '¿Quién escribió La riqueza de las naciones?', options: ['Adam Smith', 'Karl Marx', 'John Keynes', 'David Ricardo'], correctIndex: 0 },
  { id: 'eco-5b', category: 'Economía y Política', difficulty: 5, text: '¿Qué siglas identifican al Banco Central Europeo?', options: ['BCE', 'FMI', 'OCDE', 'ONU'], correctIndex: 0 },
];
