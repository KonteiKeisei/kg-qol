// A release zip: only what Foundry loads, in "dist/kg-qol v<version>.zip", with release_notes.txt for
// 3DS:ATLAS's Changelogger. The version comes from module.json; a version already built is refused.
//   node tools/release.mjs

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { releaseNotes } from "./release-notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHIP = ["module.json", "README.md", "CHANGELOG.md", "scripts", "styles", "templates"];
const fail = (message) => { console.error(message); process.exit(1); };

const { version, url, download } = JSON.parse(readFileSync(join(ROOT, "module.json"), "utf8"));
// GitHub turns the space in the zip's name into a dot.
const link = `${url}/releases/download/v${version}/kg-qol.v${version}.zip`;
if (download !== link) fail(`module.json's download should be ${link}`);
const notes = releaseNotes(readFileSync(join(ROOT, "CHANGELOG.md"), "utf8"), version);
if (!notes) fail(`CHANGELOG.md has no entry for ${version}. Changelogger shows it after the update.`);
const zip = join(ROOT, "dist", `kg-qol v${version}.zip`);
if (existsSync(zip)) fail(`${zip} exists already. Raise the version in module.json.`);

const work = mkdtempSync(join(tmpdir(), "kg-qol-"));
const out = join(work, "kg-qol");
mkdirSync(out);
for (const item of SHIP) cpSync(join(ROOT, item), join(out, item), { recursive: true });
writeFileSync(join(out, "release_notes.txt"), `${notes}\n`);
mkdirSync(join(ROOT, "dist"), { recursive: true });
// Windows' own tar writes zips with forward slashes, which Foundry needs on Linux hosts.
const tar = spawnSync(join(process.env.SystemRoot ?? "C:/Windows", "System32", "tar.exe"), ["-a", "-c", "-f", zip, "-C", work, "kg-qol"], { stdio: "inherit" });
rmSync(work, { recursive: true, force: true });
if (tar.status !== 0) fail("The zip was not made.");
console.log(`kg-qol ${version}: ${zip}`);
