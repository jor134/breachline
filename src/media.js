// Large public videos (the store trailer) served from youcanthidegame.com. Cloudflare's static assets cap each file at 25 MiB,
// so a video is kept in /public/media as numbered parts (split -b 23000000) and joined back here into one MP4 response.
// Single byte ranges are answered too, so a browser <video> can seek and YouTube/Metricool can fetch it in pieces.
const PART = 23000000;
export const VIDEOS = {
  '/media/trailer.mp4': { base: '/media/trailer_v7.mp4.part', size: 63002708 },
  '/media/trailer_v7.mp4': { base: '/media/trailer_v7.mp4.part', size: 63002708 },
};

export async function serveVideo(req, env, url) {
  const v = VIDEOS[url.pathname]; if (!v) return null;
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  let start = 0, end = v.size - 1, partial = false;
  const rh = req.headers.get('range'), rm = rh && rh.match(/^bytes=(\d*)-(\d*)$/);
  if (rh && !rm) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${v.size}` } });
  if (rm) {
    if (rm[1] === '' && rm[2] !== '') { start = Math.max(0, v.size - +rm[2]); }
    else { start = +rm[1]; if (rm[2] !== '') end = Math.min(+rm[2], v.size - 1); }
    if (start > end || start >= v.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${v.size}` } });
    partial = true;
  }
  const headers = {
    'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': String(end - start + 1),
    'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*',
  };
  if (partial) headers['content-range'] = `bytes ${start}-${end}/${v.size}`;
  if (req.method === 'HEAD') return new Response(null, { status: partial ? 206 : 200, headers });
  const first = Math.floor(start / PART), last = Math.floor(end / PART);
  const { readable, writable } = new FixedLengthStream(end - start + 1);
  (async () => {
    try {
      for (let i = first; i <= last; i++) {
        const lo = i === first ? start - i * PART : 0, hi = i === last ? end - i * PART : PART - 1;
        const r = await env.ASSETS.fetch(new Request(new URL(v.base + i, url), { headers: { range: `bytes=${lo}-${hi}` } }));
        if (!r.ok || !r.body) throw new Error('part ' + i + ' ' + r.status);
        let body = r.body;
        // an asset answered whole (no range support) is cut down to the bytes asked for
        if (r.status === 200 && (lo > 0 || hi < PART - 1)) body = r.body.pipeThrough(slice(lo, hi));
        await body.pipeTo(writable, { preventClose: true });
      }
      await writable.close();
    } catch (e) { await writable.abort(e); }
  })();
  return new Response(readable, { status: partial ? 206 : 200, headers });
}

// keep bytes lo..hi (inclusive) of a stream
function slice(lo, hi) {
  let pos = 0;
  return new TransformStream({
    transform(chunk, ctl) {
      const a = Math.max(lo - pos, 0), b = Math.min(hi - pos + 1, chunk.byteLength); pos += chunk.byteLength;
      if (b > a) ctl.enqueue(chunk.subarray(a, b));
    },
  });
}
