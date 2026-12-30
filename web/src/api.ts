// Calls to the local service.
import type { Project } from '../../core/model.ts';
import type { Inputs } from '../../core/power.ts';
import { ONLINE } from './mode.ts';
import { onlineService } from './online.ts';

export class ApiError extends Error {
  zh?: string;
  status: number;
  constructor(message: string, status: number, zh?: string) {
    super(message);
    this.status = status;
    this.zh = zh;
  }
}

export const online = ONLINE ? onlineService() : null;

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (online) {
    try {
      return online.handle(method, path, body) as T;
    } catch (e: any) {
      throw new ApiError(e.message, e.status ?? 400, e.zh);
    }
  }
  const r = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(data.error ?? `HTTP ${r.status}`, r.status, data.zh);
  return data as T;
}

export interface Info {
  version: string;
  dataDir: string;
  exportDir: string;
  desktop: boolean;
  platform: string;
  mcp: { command: string; args: string[]; env: Record<string, string> };
}

export interface CalcInfo {
  id: string;
  name: string;
  modified: number;
  test: string;
  analysis: string;
  rev: number;
}

export interface Saved {
  path: string;
  name: string;
}

export const api = {
  info: () => req<Info>('GET', '/api/info'),
  list: () => req<CalcInfo[]>('GET', '/api/projects'),
  create: (b: { name?: string; inputs?: Inputs; lang?: string }) => req<{ id: string; rev: number }>('POST', '/api/projects', b),
  get: (id: string) => req<{ project: Project; rev: number }>('GET', `/api/projects/${id}`),
  rev: (id: string) => req<{ rev: number }>('GET', `/api/projects/${id}/rev`),
  patch: (id: string, b: { name?: string; notes?: string; inputs?: Inputs; baseRev?: number }) => req<{ rev: number }>('PATCH', `/api/projects/${id}`, b),
  remove: (id: string) => req<{ ok: boolean }>('DELETE', `/api/projects/${id}`, {}),
  duplicate: (id: string, lang: string) => req<{ id: string }>('POST', `/api/projects/${id}/duplicate`, { lang }),
  export: (b: { kind: 'report' | 'csv' | 'svg' | 'png'; inputs?: Inputs; svg?: string; png?: string; fileName?: string; lang: string }) => req<Saved>('POST', '/api/export', b),
  saveFile: (id: string) => req<Saved>('POST', `/api/projects/${id}/save-file`, {}),
  reveal: (path: string) => req<{ ok: boolean }>('POST', '/api/reveal', { path }),
  openDataFolder: () => req<{ ok: boolean }>('POST', '/api/open-data-folder', {}),
  selftest: (b: unknown) => req<{ ok: boolean }>('POST', '/api/selftest', b),
};
