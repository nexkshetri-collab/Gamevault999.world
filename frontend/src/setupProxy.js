/**
 * Setup proxy for development
 * Forwards /api requests to backend server
 * 
 * NOTE: In http-proxy-middleware v3, when using app.use('/api', proxy),
 * the '/api' prefix is stripped. We work around this by proxying everything
 * and only forwarding /api routes.
 */
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function(app) {
  // Create proxy middleware - target includes the path so we don't need rewrite
  const apiProxy = createProxyMiddleware({
    target: 'http://localhost:8001',
    changeOrigin: true,
    pathFilter: '/api',  // Only proxy /api routes
    // Don't strip the prefix by using pathRewrite with empty config
    on: {
      proxyReq: (proxyReq, req, res) => {
        // Ensure the full path including /api is used
        console.log(`[HPM] Proxying: ${req.method} ${proxyReq.path}`);
      },
      error: (err, req, res) => {
        console.error('[HPM] Error:', err.message);
        if (!res.headersSent) {
          res.status(502).json({ error: 'Proxy error' });
        }
      },
    },
  });
  
  // Use without path - the filter handles which routes to proxy
  app.use(apiProxy);
};
