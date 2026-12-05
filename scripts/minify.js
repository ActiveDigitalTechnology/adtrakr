import { minify } from 'terser';
import CleanCSS from 'clean-css';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const publicDir = path.join(root, 'public');
const cleaner = new CleanCSS({ level: 2, format: { breaks: { afterRule: false } } });

async function main() {
  // Minify JS
  const jsPath = path.join(publicDir, 'js', 'app.js');
  const jsCode = fs.readFileSync(jsPath, 'utf8');
  const jsMinified = await minify(jsCode, {
    compress: true,
    mangle: true,
    format: { comments: false },
  });
  fs.writeFileSync(jsPath, jsMinified.code);

  // Minify CSS
  const cssPath = path.join(publicDir, 'css', 'app.css');
  const cssCode = fs.readFileSync(cssPath, 'utf8');
  const cssResult = cleaner.minify(cssCode);
  fs.writeFileSync(cssPath, cssResult.styles);

  console.log('Assets minified.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
