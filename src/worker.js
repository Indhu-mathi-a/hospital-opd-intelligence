export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Return 404 for missing static file requests (e.g. .js, .css, .jpg, .svg)
    const lastSegment = pathname.split('/').pop() || '';
    if (lastSegment.includes('.')) {
      return new Response('Not Found', { status: 404 });
    }

    let spaRoot = '/';
    if (pathname === '/patient' || pathname.startsWith('/patient/')) {
      spaRoot = '/patient/';
    } else if (pathname === '/hospital' || pathname.startsWith('/hospital/')) {
      spaRoot = '/hospital/';
    }

    const rewriteUrl = new URL(spaRoot, url.origin);
    return env.ASSETS.fetch(new Request(rewriteUrl, request));
  },
};
