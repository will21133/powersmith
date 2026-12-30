// The online version. What the local service does for the installed program is done here, inside the page:
// calculations are kept in the storage of the browser, files are downloaded, and nothing is sent anywhere.
import { APP_VERSION, FILE_EXT, UserError, asUserError, emptyProject, inputsSchema, parseProject, safeName, type Project } from '../../core/model.ts';
import { inputsFromQuery } from '../../core/link.ts';
import { calculate, type Inputs } from '../../core/power.ts';
import { curveCsv, reportText } from '../../core/report.ts';

const PREFIX = 'powersmith.calc.';

type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** Without storage (private windows of some browsers) the page still works, but forgets when it is closed. */
function memory(): Shelf {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
function shelf(): Shelf {
  try {
    const s = globalThis.localStorage;
    s.setItem('powersmith.try', '1');
    s.removeItem('powersmith.try');
    return s;
  } catch {
    return memory();
  }
}

const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0) * 1024 + (s.length % 1024);
};
const problem = (status: number, en: string, zh: string) => Object.assign(new UserError(en, zh), { status });
const inputsOf = (raw: unknown): Inputs => {
  const r = inputsSchema.safeParse(raw);
  if (!r.success) throw new UserError('Invalid inputs.', '输入不正确。');
  return r.data as Inputs;
};

export function onlineService(store: Shelf = shelf(), save: (name: string, data: string | Uint8Array<ArrayBuffer>, type: string) => void = download) {
  const read = (id: string) => {
    const text = store.getItem(PREFIX + id);
    if (text === null) throw problem(404, 'Calculation not found.', '找不到这个计算。');
    const x = JSON.parse(text) as { modified: number; project: unknown };
    return { modified: x.modified, project: parseProject(x.project) };
  };
  const rev = (p: Project) => hash(JSON.stringify(p));
  const write = (id: string, p: Project) => {
    const project = parseProject(p);
    try {
      store.setItem(PREFIX + id, JSON.stringify({ modified: Date.now(), project }));
    } catch {
      throw new UserError('The browser has no room left for this calculation.', '浏览器的存储空间已满，这个计算没有存下来。');
    }
    return rev(project);
  };
  const list = () => {
    const out = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      const id = k.slice(PREFIX.length);
      try {
        const { modified, project } = read(id);
        out.push({ id, name: project.name, modified, test: project.inputs.test, analysis: project.inputs.analysis, rev: rev(project) });
      } catch {
        /* skip what cannot be read */
      }
    }
    return out.sort((a, b) => b.modified - a.modified);
  };
  const create = (p: Project) => {
    const id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    return { id, rev: write(id, p) };
  };
  const unique = (name: string) => {
    const taken = new Set(list().map((x) => x.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`)) return `${name} ${i}`;
  };
  const zh = (b: any) => b?.lang === 'zh';
  const saved = (name: string, data: string | Uint8Array<ArrayBuffer>, type: string) => (save(name, data, type), { path: name, name });

  return {
    list,
    /** The calculation of a link: the one that is there already, or a new one. */
    fromLink(query: string, name: string): string | null {
      const inputs = inputsFromQuery(query);
      if (!inputs) return null;
      const same = list().find((x) => JSON.stringify(read(x.id).project.inputs) === JSON.stringify(inputs));
      return same?.id ?? create({ ...emptyProject(unique(name)), inputs }).id;
    },
    handle(method: string, path: string, b: any = {}): unknown {
      const [, , what, id, action] = path.split('/');
      if (what === 'projects' && !id) {
        if (method === 'GET') return list();
        const p = emptyProject(unique(String(b.name || (zh(b) ? '新的计算' : 'New calculation')).slice(0, 200)));
        return create(b.inputs === undefined ? p : { ...p, inputs: inputsOf(b.inputs) });
      }
      if (what === 'projects') {
        const { project } = read(id);
        if (action === 'rev') return { rev: rev(project) };
        if (action === 'duplicate') return create({ ...project, name: `${project.name} ${zh(b) ? '副本' : 'copy'}`.slice(0, 200) });
        if (action === 'save-file') return saved(`${safeName(project.name)}${FILE_EXT}`, JSON.stringify(project, null, 2), 'application/json');
        if (method === 'GET') return { project, rev: rev(project) };
        if (method === 'DELETE') return store.removeItem(PREFIX + id), { ok: true };
        // The same calculation open in two tabs
        if (typeof b.baseRev === 'number' && b.baseRev !== rev(project)) throw problem(409, 'The calculation was changed in another tab.', '这个计算在另一个标签页里被修改了。');
        const next = { ...project };
        if (typeof b.name === 'string') next.name = b.name.slice(0, 200);
        if (typeof b.notes === 'string') next.notes = b.notes.slice(0, 20000);
        if (b.inputs !== undefined) next.inputs = inputsOf(b.inputs);
        return { rev: write(id, next) };
      }
      if (what === 'export') {
        const name = safeName(String(b.fileName || 'power-analysis'));
        if (b.kind === 'png') return saved(`${name}.png`, Uint8Array.from(atob(String(b.png ?? '')), (c) => c.charCodeAt(0)), 'image/png');
        if (b.kind === 'svg') return saved(`${name}.svg`, String(b.svg ?? ''), 'image/svg+xml');
        const inputs = inputsOf(b.inputs);
        if (b.kind === 'csv') return saved(`${name}.csv`, '\uFEFF' + curveCsv(inputs), 'text/csv');
        try {
          return saved(`${name}.txt`, reportText(calculate(inputs), zh(b) ? 'zh' : 'en', APP_VERSION) + '\n', 'text/plain');
        } catch (e) {
          throw asUserError(e);
        }
      }
      throw problem(404, 'Not found', '找不到。');
    },
  };
}

function download(name: string, data: string | Uint8Array<ArrayBuffer>, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
