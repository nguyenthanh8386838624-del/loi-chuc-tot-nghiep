declare module 'archiver' {
  import type { Readable } from 'node:stream';
  import type { ZlibOptions } from 'node:zlib';

  export interface ZipArchiveOptions {
    zlib?: ZlibOptions;
    store?: boolean;
    comment?: string;
  }

  export class Archiver extends Readable {
    pipe<T extends NodeJS.WritableStream>(destination: T, options?: { end?: boolean }): T;
    append(source: string | Buffer | NodeJS.ReadableStream, data: { name: string }): this;
    file(filename: string, data: { name: string }): this;
    directory(dirpath: string, destpath: string | false): this;
    finalize(): Promise<void>;
  }

  export class ZipArchive extends Archiver {
    constructor(options?: ZipArchiveOptions);
  }
}
