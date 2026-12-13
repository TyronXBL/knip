import { lstatSync } from 'node:fs';
import type { MainOptions } from './util/create-options.ts';
import { type FileDescriptor, FileEntryCache } from './util/file-entry-cache.ts';
import { timerify } from './util/Performance.ts';
import { version } from './version.ts';

const dummyFileDescriptor: FileDescriptor<any> = { key: '', changed: true, notFound: true };

export class CacheConsultant<T> {
  private cache: FileEntryCache<T> | undefined;
  getFileDescriptor: (filePath: string) => FileDescriptor<T> = () => dummyFileDescriptor;
  reconcile: () => void = () => {};
  removeEntry: (filePath: string) => void = () => {};
  setFileData: (filePath: string, data: T) => void = () => {};
  private dirMtimes = new Map<string, number>();

  constructor(name: string, options: MainOptions) {
    if (!options.isCache) return;
    const cacheName = `${name.replace(/[^a-z0-9]/g, '-').replace(/-*$/, '')}-${options.isProduction ? '-prod' : ''}-${version}`;
    this.cache = new FileEntryCache(cacheName, options.cacheLocation);
    this.getFileDescriptor = timerify(this.cache.getFileDescriptor.bind(this.cache));
    this.reconcile = timerify(this.cache.reconcile.bind(this.cache));
    this.removeEntry = timerify(this.cache.removeEntry.bind(this.cache));
    this.setFileData = this.cache.setFileData.bind(this.cache);
  }

  getCachedFile(filePath: string): { data: T; analyzedAt: number } | undefined {
    if (!this.cache) return undefined;
    const { changed, meta } = this.cache.getFileDescriptor(filePath);
    if (changed || meta?.data === undefined) return undefined;
    return { data: meta.data, analyzedAt: meta.analyzedAt ?? 0 };
  }

  getDirMtime(dir: string) {
    let mtime = this.dirMtimes.get(dir);
    if (mtime === undefined) {
      mtime = lstatSync(dir, { throwIfNoEntry: false })?.mtimeMs ?? 0;
      this.dirMtimes.set(dir, mtime);
    }
    return mtime;
  }
}
