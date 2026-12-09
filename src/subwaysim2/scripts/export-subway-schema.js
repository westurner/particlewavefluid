import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { SUBWAY_SIMULATOR_DEFAULTS, SUBWAY_SIMULATOR_JSON_SCHEMA } from '../src/simulatorParameterSchema.js';

const outputs = [
	['../docs/schemas/subwaysim2.parameters.schema.json', SUBWAY_SIMULATOR_JSON_SCHEMA],
	['../docs/schemas/subwaysim2.defaults.json', SUBWAY_SIMULATOR_DEFAULTS]
];

for (const [relativePath, value] of outputs) {
	const outputUrl = new URL(relativePath, import.meta.url);
	await mkdir(dirname(fileURLToPath(outputUrl)), { recursive: true });
	await writeFile(outputUrl, `${JSON.stringify(value, null, 2)}\n`);
	console.log(`Wrote ${fileURLToPath(outputUrl)}`);
}