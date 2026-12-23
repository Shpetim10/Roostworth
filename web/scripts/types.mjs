// Exports the API description with the project's Python, then writes the TypeScript types.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("..", import.meta.url));
const root = join(web, "..");
const windows = process.platform === "win32";
const python = join(root, ".venv", windows ? "Scripts/python.exe" : "bin/python");
const code = "import json; from api.main import app; print(json.dumps(app.openapi(), indent=2))";

const description = execFileSync(python, ["-c", code], { cwd: root, encoding: "utf8" });
const schema = join(root, "api", "openapi.json");
writeFileSync(schema, description.replaceAll("\r\n", "\n"));

const cli = join(web, "node_modules", "openapi-typescript", "bin", "cli.js");
execFileSync(process.execPath, [cli, schema, "-o", join(web, "lib", "api-types.ts")], { stdio: "inherit" });
