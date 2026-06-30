import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const projectRoot = join(__dirname, '..', '..');
export const workflowsDir = join(projectRoot, 'workflows');
export const mcpConfigPath = join(projectRoot, '.cursor', 'mcp.json');

export function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'workflow';
}

export function loadN8nConfig() {
  const mcpConfig = JSON.parse(readFileSync(mcpConfigPath, 'utf8'));
  const env = mcpConfig.mcpServers?.['n8n-mcp']?.env ?? {};
  const apiUrl = env.N8N_API_URL?.replace(/\/$/, '');
  const apiKey = env.N8N_API_KEY;

  if (!apiUrl || !apiKey) {
    throw new Error('Missing N8N_API_URL or N8N_API_KEY in .cursor/mcp.json');
  }

  return { apiUrl, apiKey };
}

export function workflowFilename(workflow) {
  return `${slugify(workflow.name)}_${workflow.id}.json`;
}

export function toExportPayload(workflow) {
  return {
    id: workflow.id,
    name: workflow.name,
    active: workflow.active,
    isArchived: workflow.isArchived,
    nodes: workflow.nodes,
    connections: workflow.connections,
    settings: workflow.settings,
    staticData: workflow.staticData ?? null,
    meta: workflow.meta ?? null,
    pinData: workflow.pinData ?? null,
    versionId: workflow.versionId,
    tags: workflow.tags ?? [],
    createdAt: workflow.createdAt,
    updatedAt: workflow.updatedAt,
  };
}

export function toDeployPayload(localWorkflow) {
  return {
    name: localWorkflow.name,
    nodes: localWorkflow.nodes,
    connections: localWorkflow.connections,
    settings: localWorkflow.settings ?? { executionOrder: 'v1' },
    staticData: localWorkflow.staticData ?? undefined,
    meta: localWorkflow.meta ?? undefined,
  };
}

export async function n8nRequest(apiUrl, apiKey, path, options = {}) {
  const response = await fetch(`${apiUrl}/api/v1${path}`, {
    ...options,
    headers: {
      'X-N8N-API-KEY': apiKey,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const detail = typeof body === 'object' ? JSON.stringify(body) : body;
    throw new Error(`${options.method ?? 'GET'} ${path} failed: ${response.status} ${detail}`);
  }

  return body;
}
