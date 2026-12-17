import { join, resolve } from 'node:path';
import { ROOT } from '../env.ts';

/** Basisverzeichnis für benutzereigene Engine-Daten (nie im Git-Repo). */
export const engineDataDir = () => resolve(process.env.ENGINE_DATA_DIR?.trim() || resolve(ROOT, 'data/engine'));

/** Generierte Units (JSON). CONTENT_DIR überschreibt (z. B. in Tests). */
export const contentDir = () => resolve(process.env.CONTENT_DIR?.trim() || join(engineDataDir(), 'content'));

/** Generierte Wissenssammlungen + Voraussetzungsgraphen. KNOWLEDGE_DIR überschreibt (z. B. in Tests). */
export const knowledgeDir = () => resolve(process.env.KNOWLEDGE_DIR?.trim() || join(engineDataDir(), 'wissen'));

/** Hochgeladene Quelldateien (uploads/<id>/source.<ext>). */
export const uploadsDir = () => join(engineDataDir(), 'uploads');

/** Temporäre Arbeitsverzeichnisse für Konvertierung & Pipeline. */
export const workDir = () => join(engineDataDir(), 'work');
