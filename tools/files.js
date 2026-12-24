// Every file under a folder.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function filesUnder(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).filter((name) => name !== '.DS_Store').sort()
    .flatMap((name) => filesUnder(join(path, name)));
}
