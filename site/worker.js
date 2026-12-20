// The site's Worker. Static assets answer every path but one: this retired registry item, which `run_worker_first`
// sends here before the asset lookup, so a stale copy of it can never be served. The nine valid registry redirects
// and all current content stay static.
export default {
    fetch(request, env) {
        if (new URL(request.url).pathname !== '/r/layout-arrangements.json') {
            return env.ASSETS.fetch(request)
        }
        return new Response(request.method === 'HEAD' ? null : JSON.stringify({
            error: 'Gone',
            message: 'The layout-arrangements registry item has been removed.'
        }), {
            status: 410,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store',
                'Access-Control-Allow-Origin': '*',
                'X-Robots-Tag': 'noindex',
                'X-Content-Type-Options': 'nosniff'
            }
        })
    }
}
