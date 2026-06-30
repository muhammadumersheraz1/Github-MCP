#!/usr/bin/env node
/**
 * Pull live n8n workflows into local workflows/ folder.
 * Use when live changed outside this project and you need to refresh local copies.
 */
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import {
  loadN8nConfig,
  n8nRequest,
  toExportPayload,
  workflowFilename,
  workflowsDir,
} from './lib/n8n-config.mjs';

async function main() {
  const { apiUrl, apiKey } = loadN8nConfig();

  if (!existsSync(workflowsDir)) {
    mkdirSync(workflowsDir, { recursive: true });
  }

  const listData = await n8nRequest(apiUrl, apiKey, '/workflows?limit=250');
  const workflows = listData.data ?? [];
  const manifest = [];

  for (const summary of workflows) {
    const workflow = await n8nRequest(apiUrl, apiKey, `/workflows/${summary.id}`);
    const filename = workflowFilename(workflow);
    const filepath = join(workflowsDir, filename);

    writeFileSync(filepath, JSON.stringify(toExportPayload(workflow), null, 2) + '\n');
    manifest.push({
      id: workflow.id,
      name: workflow.name,
      active: workflow.active,
      isArchived: workflow.isArchived,
      nodeCount: workflow.nodes?.length ?? 0,
      file: filename,
      updatedAt: workflow.updatedAt,
    });

    console.log(`Pulled: ${filename}`);
  }

  writeFileSync(
    join(workflowsDir, 'index.json'),
    JSON.stringify(
      {
        syncedAt: new Date().toISOString(),
        count: manifest.length,
        workflows: manifest,
      },
      null,
      2,
    ) + '\n',
  );

  console.log(`\nPulled ${manifest.length} workflow(s) from live n8n → workflows/`);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
