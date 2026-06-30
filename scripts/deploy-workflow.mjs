#!/usr/bin/env node
/**
 * Deploy local workflow JSON from workflows/ to live n8n.
 *
 * Usage:
 *   node scripts/deploy-workflow.mjs <workflow-file-or-id>
 *   node scripts/deploy-workflow.mjs --all
 *
 * Always edit workflows/*.json locally first, then deploy with this script.
 */
import {
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  unlinkSync,
} from 'fs';
import { join, basename } from 'path';
import {
  loadN8nConfig,
  n8nRequest,
  toDeployPayload,
  toExportPayload,
  workflowFilename,
  workflowsDir,
} from './lib/n8n-config.mjs';

function findWorkflowFile(target) {
  if (!target) return null;

  const direct = join(workflowsDir, target);
  if (existsSync(direct)) return direct;

  const files = readdirSync(workflowsDir).filter((f) => f.endsWith('.json') && f !== 'index.json');
  const byId = files.find((f) => f.includes(`_${target}.json`) || f === `${target}.json`);
  if (byId) return join(workflowsDir, byId);

  const byName = files.find((f) => f.toLowerCase().includes(target.toLowerCase()));
  if (byName) return join(workflowsDir, byName);

  return null;
}

function loadLocalWorkflow(filepath) {
  const workflow = JSON.parse(readFileSync(filepath, 'utf8'));
  if (!workflow.name || !Array.isArray(workflow.nodes) || !workflow.connections) {
    throw new Error(`Invalid workflow file (needs name, nodes, connections): ${filepath}`);
  }
  return workflow;
}

function saveLocalWorkflow(workflow) {
  const filepath = join(workflowsDir, workflowFilename(workflow));
  writeFileSync(filepath, JSON.stringify(toExportPayload(workflow), null, 2) + '\n');
  return filepath;
}

async function deployOne(filepath, { apiUrl, apiKey }) {
  const local = loadLocalWorkflow(filepath);
  const payload = toDeployPayload(local);
  const wasActive = local.active === true;

  let remote;
  if (local.id) {
    remote = await n8nRequest(apiUrl, apiKey, `/workflows/${local.id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    console.log(`Updated live workflow: ${remote.name} (${remote.id})`);
  } else {
    remote = await n8nRequest(apiUrl, apiKey, '/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    console.log(`Created live workflow: ${remote.name} (${remote.id})`);

    if (basename(filepath) !== workflowFilename(remote)) {
      unlinkSync(filepath);
    }
  }

  if (wasActive && !remote.active) {
    await n8nRequest(apiUrl, apiKey, `/workflows/${remote.id}/activate`, { method: 'POST' });
    remote.active = true;
    console.log(`Activated workflow: ${remote.id}`);
  }

  const savedPath = saveLocalWorkflow(remote);
  console.log(`Local copy saved: ${savedPath}`);
  return remote;
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`Usage:
  node scripts/deploy-workflow.mjs <workflow-file-or-id>
  node scripts/deploy-workflow.mjs --all

Edit workflows/*.json locally first, then deploy to live n8n.`);
    process.exit(0);
  }

  const { apiUrl, apiKey } = loadN8nConfig();

  if (args.includes('--all')) {
    const files = readdirSync(workflowsDir)
      .filter((f) => f.endsWith('.json') && f !== 'index.json')
      .map((f) => join(workflowsDir, f));

    for (const file of files) {
      await deployOne(file, { apiUrl, apiKey });
    }

    console.log(`\nDeployed ${files.length} workflow(s) to live n8n.`);
    return;
  }

  const target = args[0];
  const filepath = findWorkflowFile(target);
  if (!filepath) {
    console.error(`Workflow not found locally: ${target}`);
    console.error('Run: node scripts/sync-workflows.mjs');
    process.exit(1);
  }

  await deployOne(filepath, { apiUrl, apiKey });
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
