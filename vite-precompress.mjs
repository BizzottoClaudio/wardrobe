import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const brotli = promisify(brotliCompress);
const gz = promisify(gzip);

/**
 * Writes `<file>.br` and `<file>.gz` next to every JS, CSS and HTML file of the build over 1 kB, for the
 * standalone server to send as they are. gzip is for plain http addresses other
 * than localhost: browsers ask for brotli only in a secure context.
 */
export function precompress() {
  return {
    name: "wardrobe-precompress",
    apply: "build",
    async writeBundle({ dir }, bundle) {
      await Promise.all(Object.keys(bundle).filter((name) => /\.(js|css|html)$/.test(name)).map(async (name) => {
        const file = path.join(dir, name);
        const content = await readFile(file);
        if (content.length < 1024) return;
        await Promise.all([
          brotli(content, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: content.length } }).then((out) => writeFile(`${file}.br`, out)),
          gz(content, { level: 9 }).then((out) => writeFile(`${file}.gz`, out)),
        ]);
      }));
    },
  };
}
