import { readdirSync } from 'node:fs';
import path from 'node:path';

const data = [
  { id: 'valeria', name: 'Valeria Rex', category: 'Historia', image: 'Valeria-Rex-Historia.jpg', marker: 'Valeria-Rex' },
  { id: 'atlas', name: 'Atlas', category: 'Geografía', image: 'Atlas-Geografia.jpg', marker: 'Atlas' },
  { id: 'lexia', name: 'Lexia', category: 'Literatura y Lengua', image: 'Lexia-Literatura-Lengua.jpg', marker: 'Lexia' },
  { id: 'quanta', name: 'Dr. Quanta', category: 'Ciencias', image: 'Dr.Quanta-Ciencias.jpg', marker: 'Dr.Quanta' },
  { id: 'crescendo', name: 'Crescendo', category: 'Arte y Música', image: 'Crescendo-Arte-Musica.jpg', marker: 'Crescendo' },
  { id: 'logos', name: 'Logos', category: 'Filosofía y Pensamiento', image: 'Logos-Filosofia-Pensamiento.jpg', marker: 'Logos' },
  { id: 'magnate', name: 'Magnate', category: 'Economía y Política', image: 'Magnate-Economia-Politica.jpg', marker: 'Magnate' },
  { id: 'striker', name: 'Striker', category: 'Deportes y Cultura', image: 'Striker-Deportes-Cultura.jpg', marker: 'Striker' },
];

const stages = readdirSync(path.resolve(process.cwd(), 'imagenes/escenarios'));
export const characters = data.map(({ marker, image, ...character }) => {
  const stage = stages.find((file) => file.normalize('NFC').includes(`Escenario-${marker}`));
  if (!stage) throw new Error(`Falta el escenario de ${character.name}`);
  return { ...character, imageUrl: `/assets/personajes/${encodeURIComponent(image)}`, stageUrl: `/assets/escenarios/${encodeURIComponent(stage)}` };
});
