// Only these files may be served. Never copy a directory recursively.
const fs = require('node:fs');
const {join, dirname} = require('node:path');
const files = [
  "index.html",
  "sw.js",
  "manifest.webmanifest",
  "apple-touch-icon-tree.png",
  "icon-tree-192.png",
  "icon-tree-512.png",
  "icon-tree-maskable-512.png",
  "splash-1320x2868-black.png",
  "splash-1320x2868-dark.png",
  "fonts/GolosText-cyrillic-q5uCsoe9Lv.woff2",
  "fonts/GolosText-latin-q5uCsoe9Lv.woff2",
  "fonts/GolosText-rub400-2626f3c1.woff2",
  "fonts/GolosText-rub500-1ffbb4e5.woff2",
  "fonts/GolosText-rub600-48126017.woff2",
  "fonts/Unbounded-cyrillic-Yq6W-LOTXC.woff2",
  "fonts/Unbounded-latin-Yq6W-LOTXC.woff2",
  "fonts/Unbounded-rub500-fd96e1a7.woff2",
  "fonts/Unbounded-rub700-56dd8e8b.woff2"
];
function buildPublicSite() {
  const root = fs.realpathSync(join(__dirname, '../..'));
  const dest = fs.mkdtempSync(join(require('node:os').tmpdir(), 'moi-public-'));
  for (const file of files) {
    const src = join(root,file), out = join(dest,file);
    if (fs.realpathSync(src) !== src || !fs.lstatSync(src).isFile()) throw Error(file);
    fs.mkdirSync(dirname(out), {recursive:true});
    fs.copyFileSync(src,out,fs.constants.COPYFILE_EXCL);
  }
  return dest;
}
module.exports = {buildPublicSite};
if (require.main === module) console.log(buildPublicSite());
