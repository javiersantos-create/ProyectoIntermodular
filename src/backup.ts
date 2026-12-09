import { backup, DatabaseSync } from 'node:sqlite';
import { chmodSync, linkSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

function inside(candidate: string, parent: string): boolean {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/** Crea una copia SQLite sin sobrescribir archivos y devuelve su ruta absoluta. */
export async function createBackup(sourceFile: string, destinationDirectory: string): Promise<string> {
  if (!path.isAbsolute(destinationDirectory)) throw new Error('El destino debe ser una carpeta existente con ruta absoluta.');
  const source = realpathSync(sourceFile), destination = realpathSync(destinationDirectory);
  if (!statSync(source).isFile()) throw new Error('La base de origen no es un archivo.');
  if (!statSync(destination).isDirectory()) throw new Error('El destino no es una carpeta.');
  const project = realpathSync(process.cwd());
  if (inside(destination, project) || inside(destination, path.dirname(source))) throw new Error('El destino debe estar fuera del proyecto y de la carpeta de datos.');
  const db = new DatabaseSync(source, { readOnly: true });
  let temporaryDirectory: string | null = null;
  try {
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name));
    if (!['users', 'sessions', 'guest_trials', 'match_history'].every(name => tables.has(name))) throw new Error('El archivo no contiene la estructura esperada de Trivia Fighter.');
    temporaryDirectory = mkdtempSync(path.join(destination, '.trivia-backup-'));
    chmodSync(temporaryDirectory, 0o700);
    const temporaryFile = path.join(temporaryDirectory, 'snapshot.sqlite');
    await backup(db, temporaryFile);
    const snapshot = new DatabaseSync(temporaryFile, { readOnly: true });
    try { if (snapshot.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok') throw new Error('La comprobación de la copia ha fallado.'); }
    finally { snapshot.close(); }
    chmodSync(temporaryFile, 0o600);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = path.join(destination, `trivia-fighter-${stamp}-${randomBytes(4).toString('hex')}.sqlite`);
    linkSync(temporaryFile, target);
    return target;
  } finally {
    db.close();
    if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const destination = process.argv[2];
  if (!destination || process.argv.length !== 3) {
    console.error('Uso: pnpm backup /ruta/absoluta/a/carpeta-existente'); process.exitCode = 1;
  } else {
    const dataDir = path.resolve(process.env.TRIVIA_DATA_DIR || path.join(process.cwd(), 'data'));
    void createBackup(path.join(dataDir, 'accounts.sqlite'), destination)
      .then(file => console.log(`Copia creada: ${file}`))
      .catch(error => { console.error(`No se pudo crear la copia: ${error instanceof Error ? error.message : 'error desconocido'}`); process.exitCode = 1; });
  }
}
