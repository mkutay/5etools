import {execFileSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

describe("Docker site assets", () => {
	let root;
	const write = (file, text) => writeFileSync(join(root, file), text);
	const read = file => readFileSync(join(root, file), "utf8");
	const prepare = () => execFileSync(process.execPath, ["docker/prepare-assets.mjs", root]);
	const html = [
		"<script src=\"sw-injector.js\"></script>",
		"<script src=\"/js/navigation.js\"></script>",
		"<link href=\"css/main.css\">",
		"<script src=\"https://example.com/js/external.js\"></script>",
	].join("\n");

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "5etools-assets-"));
		for (const dir of ["js", "css"]) mkdirSync(join(root, dir));
		write("index.html", html);
		write("css/main.css", "");
		write("js/navigation.js", "import {load} from \"./sheet.js\"; import(\"./sheet.js\");");
		write("js/sheet.js", "export const load = 1;");
	});

	afterEach(() => rmSync(root, {recursive: true, force: true}));

	it("Should invalidate the whole module graph when a dependency changes", () => {
		prepare();
		const page = read("index.html");
		const version = page.match(/navigation\.js\?v=([a-f0-9]+)/)[1];
		expect(page).toContain(`css/main.css?v=${version}`);
		expect(page).toContain("src=\"https://example.com/js/external.js\"");
		expect(page).not.toContain("sw-injector.js");
		expect(read("js/navigation.js")).toBe(`import {load} from "./sheet.js?v=${version}"; import("./sheet.js?v=${version}");`);

		write("index.html", html);
		write("js/navigation.js", "import {load} from \"./sheet.js\"; import(\"./sheet.js\");");
		write("js/sheet.js", "export const load = 2;");
		prepare();
		expect(read("index.html")).not.toContain(version);
	});

	it("Should keep the original files for releases with a generated service worker", () => {
		write("sw.js", "");
		write("sw-injector.js", "");
		prepare();
		expect(read("index.html")).toBe(html);
		expect(read("js/navigation.js")).not.toContain("?v=");
	});
});
