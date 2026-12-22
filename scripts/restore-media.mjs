import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(resolve(root, 'media-parts/manifest.json'), 'utf8'));
const digest = (data) => createHash('sha256').update(data).digest('hex');
const chunks = [];
for (const part of manifest.parts) {
  const data = await readFile(resolve(root, part.path));
  if (data.length !== part.size || digest(data) !== part.sha256) {
    throw new Error(`O ficheiro de vídeo está incompleto: ${part.path}`);
  }
  chunks.push(data);
}
const video = Buffer.concat(chunks);
if (video.length !== manifest.size || digest(video) !== manifest.sha256) {
  throw new Error('O vídeo reconstituído não corresponde ao original.');
}
const output = resolve(root, manifest.output);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, video);
console.log(`Vídeo da 2.ª edição verificado: ${video.length} bytes.`);
