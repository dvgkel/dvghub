import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

for (const htmlFile of ['index.html', 'admin.html', 'activity.html']) {
  const src = path.join(root, htmlFile);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distDir, htmlFile));
  }
}

for (const dirName of ['css', 'js', 'assets']) {
  const src = path.join(root, dirName);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(distDir, dirName), { recursive: true, force: true });
  }
}

const publicDir = path.join(root, 'public');
if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, distDir, { recursive: true, force: true });
}

const srcAssetsDir = path.join(root, 'src', 'assets');
if (fs.existsSync(srcAssetsDir)) {
  fs.cpSync(srcAssetsDir, path.join(distDir, 'src', 'assets'), { recursive: true, force: true });
}

console.log('Static site files copied cleanly to dist/');
