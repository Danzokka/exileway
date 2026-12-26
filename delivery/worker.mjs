// Entrega o que está no bucket de versões: só leitura, e só os nomes desta lista.
const VERSION = String.raw`\d+\.\d+\.\d+`;
const INSTALLER = 'exileway-setup.exe';
// versão publicada nunca muda; o que aponta para a mais nova precisa mudar logo
const FOREVER = 'public, max-age=31536000, immutable', SHORT = 'public, max-age=60';
const FILES = [
  [/^latest\.json$/, 'application/json; charset=utf-8', SHORT],
  [/^exileway-setup\.exe$/, 'application/octet-stream', SHORT],
  [new RegExp(`^v${VERSION}/exileway-setup\\.exe$`), 'application/octet-stream', FOREVER],
  [new RegExp(`^v${VERSION}/exileway-setup\\.exe\\.sig$`), 'text/plain; charset=utf-8', FOREVER],
  [new RegExp(`^v${VERSION}/notes\\.md$`), 'text/markdown; charset=utf-8', FOREVER],
];

const plain = (status, text, headers) => new Response(text, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

// o instalador de nome fixo sai do latest.json, para os dois trocarem de versão na mesma gravação
async function newestInstaller(bucket) {
  const latest = await bucket.get('latest.json');
  if (!latest) return null;
  const { version } = await latest.json();
  if (!new RegExp(`^${VERSION}$`).test(version)) throw new Error('latest.json sem versão válida');
  return `v${version}/${INSTALLER}`;
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    const name = new URL(request.url).pathname.slice(1);
    const file = FILES.find(([pattern]) => pattern.test(name));
    if (!file) return plain(404, 'Not Found');
    const key = name === INSTALLER ? await newestInstaller(env.BUCKET) : name;
    if (!key) return plain(404, 'Not Found');

    let object;
    if (request.method === 'HEAD') object = await env.BUCKET.head(key);
    else {
      try {
        // o R2 não entende If-Range: sem esse cuidado, um download retomado misturaria duas versões
        object = await env.BUCKET.get(key, request.headers.has('If-Range') ? {} : { range: request.headers });
      } catch (error) {
        if (!String(error?.message).endsWith('(10039)')) throw error; // 10039: trecho fora do arquivo
        const whole = await env.BUCKET.head(key);
        return whole ? plain(416, 'Range Not Satisfiable', { 'Content-Range': `bytes */${whole.size}` }) : plain(404, 'Not Found');
      }
    }
    if (!object) return plain(404, 'Not Found');

    const headers = new Headers({ 'Content-Type': file[1], 'Cache-Control': file[2], ETag: object.httpEtag, 'Accept-Ranges': 'bytes' });
    if (request.method === 'HEAD') {
      headers.set('Content-Length', object.size);
      return new Response(null, { headers });
    }
    const { offset = 0, length = object.size } = object.range ?? {};
    if (length === object.size) return new Response(object.body, { headers });
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    return new Response(object.body, { status: 206, headers });
  },
};
