import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// Saved lists live next to the other Vicinae personal data, which syncs through iCloud
// (see dotfiles/vicinae/install.sh). The commands manage them; no need to edit them by hand.
const DATA_DIR = join(homedir(), "Documents/work/files/vicinae/data");

export function loadList<T>(
  file: string,
  isItem: (value: unknown) => value is T,
): T[] {
  const path = join(DATA_DIR, file);
  if (!existsSync(path)) return [];
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  return Array.isArray(data) ? data.filter(isItem) : [];
}

export function saveList<T>(file: string, items: T[]) {
  const path = join(DATA_DIR, file);
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(items, null, 2) + "\n");
  renameSync(tmp, path);
}
