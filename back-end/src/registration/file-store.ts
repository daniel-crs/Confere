import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import type { UploadedPart } from './registration.schema.js';

export type SavedFile = {
  storageKey: string;
  mimeType: string;
  originalFilename: string;
  sizeBytes: number;
};

@Injectable()
export class FileStore {
  private readonly directory = registrationBinaryDirectory();

  async saveAll(parts: readonly UploadedPart[]): Promise<SavedFile[]> {
    await mkdir(this.directory, { recursive: true });
    const saved: SavedFile[] = [];
    try {
      for (const part of parts) {
        saved.push(await this.writePart(part));
      }
      return saved;
    } catch (error) {
      await this.discard(saved);
      throw error;
    }
  }

  async read(storageKey: string): Promise<Buffer> {
    return readFile(path.join(this.directory, storageKey));
  }

  async discard(saved: readonly SavedFile[]): Promise<void> {
    await Promise.all(
      saved.map((file) =>
        rm(path.join(this.directory, file.storageKey), { force: true }),
      ),
    );
  }

  private async writePart(part: UploadedPart): Promise<SavedFile> {
    const storageKey = randomUUID();
    await writeFile(path.join(this.directory, storageKey), part.content);
    return {
      storageKey,
      mimeType: part.mimeType,
      originalFilename: part.filename,
      sizeBytes: part.content.length,
    };
  }
}

export function registrationBinaryDirectory(): string {
  const configured = process.env.CONFERE_REGISTRATION_FILES_DIR;
  if (typeof configured === 'string' && configured.length > 0) {
    return configured;
  }
  // Vitest: PID isola suítes e2e em paralelo. Local: pasta estável sobrevive a reinício.
  const segment =
    process.env.VITEST !== undefined ? String(process.pid) : 'local';
  return path.join(os.tmpdir(), 'confere-registration', segment);
}
