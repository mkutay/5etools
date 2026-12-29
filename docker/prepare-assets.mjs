import {createHash} from "node:crypto";
import {existsSync, globSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import process from "node:process";

// Release builds already have a service worker with a precache manifest for the original files.
const root = process.argv[2];
if (existsSync(join(root, "sw-injector.js")) && existsSync(join(root, "sw.js"))) process.exit(0);

const assets = globSync(["js/**/*.js", "lib/**/*.js", "css/**/*.css"], {cwd: root}).sort();
const hash = createHash("sha256");
for (const file of assets) hash.update(file).update(readFileSync(join(root, file)));
const version = hash.digest("hex").slice(0, 16);

// Use the same URL for a module whether it is loaded by HTML, a static import, or a dynamic import.
// A query string on a parent module is not inherited by its relative imports.
const files = [...globSync("**/*.html", {cwd: root}), ...assets.filter(file => file.startsWith("js/"))];
for (const file of files) {
	const path = join(root, file);
	const original = readFileSync(path, "utf8");
	const updated = original
		.replace(/<script[^>]*\bsrc="sw-injector\.js"><\/script>/g, "")
		.replace(/\b(src|href)="(\/?(?:css|js|lib)\/[^"]+\.(?:js|css))"/g, `$1="$2?v=${version}"`)
		.replace(/(\b(?:from|import)\s*\(?\s*["'])(\.{1,2}\/[^"']+\.js)(["'])/g, `$1$2?v=${version}$3`);
	if (original !== updated) writeFileSync(path, updated);
}
