// Entrega los .mp4 por partes (HTTP Range). Safari y iPhone no reproducen video sin esto.
// El resto del sitio no pasa por aquí: ver "run_worker_first" en wrangler.jsonc.
export default {
  async fetch(request, env) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    const headersIn = new Headers(request.headers);
    headersIn.delete('Range');
    headersIn.delete('If-Range');
    if (range) {
      headersIn.delete('If-None-Match');
      headersIn.delete('If-Modified-Since');
    }
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: range ? 'GET' : request.method, headers: headersIn }));
    const headers = new Headers(asset.headers);
    if (asset.status !== 200) return asset;
    headers.set('Accept-Ranges', 'bytes');
    if (!range || (range[1] === '' && range[2] === '')) return new Response(asset.body, { status: 200, headers });

    const data = await asset.arrayBuffer();
    const size = data.byteLength;
    let start, end;
    if (range[1] === '') {
      start = Math.max(0, size - Number(range[2]));
      end = size - 1;
    } else {
      start = Number(range[1]);
      end = range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
    }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(request.method === 'HEAD' ? null : data.slice(start, end + 1), { status: 206, headers });
  },
};
