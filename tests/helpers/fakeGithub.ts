// Un GitHub finto, in memoria: quanto basta al Worker (ramo, commit, alberi, blob, GraphQL sui contenuti).
import { createHash } from 'node:crypto';

type Files = Record<string, string>; // percorso → contenuto (testo, o base64 con prefisso «b64:»)
export function fakeGithub(start: Files, branch = 'main') {
  const sha = (x: unknown) => createHash('sha1').update(JSON.stringify(x)).digest('hex');
  const commits: Record<string, { tree: string; message: string; parents: string[] }> = {};
  const trees: Record<string, Files> = {}; const blobs: Record<string, string> = {};
  const addTree = (files: Files) => { const id = sha(files); trees[id] = files; return id; };
  const addCommit = (tree: string, message: string, parents: string[]) => { const id = sha({ tree, message, parents }); commits[id] = { tree, message, parents }; return id; };
  const state = { head: addCommit(addTree(start), 'inizio', []), requests: [] as string[], failNextRefUpdate: 0 };
  const files = () => trees[commits[state.head].tree];
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  async function handle(method: string, url: string, bodyText: string | undefined, auth: string | null): Promise<Response> {
    const u = new URL(url); const p = decodeURIComponent(u.pathname); const body = bodyText ? JSON.parse(bodyText) : undefined;
    state.requests.push(`${method} ${p}`);
    if (auth !== 'Bearer buono') return json({ message: 'Bad credentials' }, 401);
    if (p === '/graphql') {
      const dir = (prefix: string): any[] => {
        const names = new Set(Object.keys(files()).filter((f) => f.startsWith(prefix)).map((f) => f.slice(prefix.length).split('/')[0]));
        return [...names].map((name) => (files()[prefix + name] !== undefined
          ? { name, type: 'blob', object: { text: files()[prefix + name], isTruncated: false } }
          : { name, type: 'tree', object: { entries: dir(`${prefix}${name}/`) } }));
      };
      return json({ data: { repository: { ref: body.variables.ref === `refs/heads/${branch}` ? { target: { oid: state.head } } : null, object: { entries: dir('content/') } } } });
    }
    let m: RegExpExecArray | null;
    if ((m = /\/git\/ref\/heads\/(.+)$/.exec(p)) && method === 'GET') return m[1] === branch ? json({ object: { sha: state.head } }) : json({}, 404);
    if ((m = /\/git\/commits\/([0-9a-f]+)$/.exec(p)) && method === 'GET') return json({ tree: { sha: commits[m[1]].tree } });
    if (/\/git\/blobs$/.test(p) && method === 'POST') { const id = sha(body); blobs[id] = `b64:${body.content}`; return json({ sha: id }, 201); }
    if (/\/git\/trees$/.test(p) && method === 'POST') {
      const next = { ...trees[body.base_tree] };
      for (const t of body.tree) { if (t.sha === null) delete next[t.path]; else next[t.path] = t.content ?? blobs[t.sha]; }
      return json({ sha: addTree(next) }, 201);
    }
    if (/\/git\/commits$/.test(p) && method === 'POST') return json({ sha: addCommit(body.tree, body.message, body.parents) }, 201);
    if (/\/git\/refs\/heads\//.test(p) && method === 'PATCH') {
      if (state.failNextRefUpdate > 0 || commits[body.sha].parents[0] !== state.head) { state.failNextRefUpdate--; return json({ message: 'Update is not a fast forward' }, 422); }
      state.head = body.sha; return json({ object: { sha: state.head } });
    }
    if (/\/commits$/.test(p) && method === 'GET') { const out: unknown[] = []; for (let c = state.head; c; c = commits[c].parents[0]) out.push({ sha: c, commit: { message: commits[c].message } }); return json(out); }
    if ((m = /\/contents\/(.+)$/.exec(p)) && method === 'GET') {
      const ref = u.searchParams.get('ref') ?? ''; const tree = commits[ref] ? trees[commits[ref].tree] : files(); const text = tree[m[1]];
      if (text === undefined) return json({ message: 'Not Found' }, 404);
      return new Response(text.startsWith('b64:') ? Buffer.from(text.slice(4), 'base64') : text);
    }
    return json({ message: `non gestito: ${method} ${p}` }, 500);
  }
  return { state, files, commits, handle, log: () => { const out: string[] = []; for (let c = state.head; c; c = commits[c].parents[0]) out.push(commits[c].message); return out; } };
}
