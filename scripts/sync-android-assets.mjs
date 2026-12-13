import fs from "fs";
import path from "path";

const rootDir = path.resolve(import.meta.dirname, "..");
const distDir = path.join(rootDir, "dist");
const androidAssetsWww = path.join(
  rootDir,
  "android",
  "app",
  "src",
  "main",
  "assets",
  "www"
);

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  console.error("dist/index.html not found. Run `npm run build` first.");
  process.exit(1);
}

fs.rmSync(androidAssetsWww, { recursive: true, force: true });
fs.mkdirSync(androidAssetsWww, { recursive: true });
fs.cpSync(distDir, androidAssetsWww, { recursive: true, force: true });

console.log(`Synced Vite build -> ${path.relative(rootDir, androidAssetsWww)}`);
