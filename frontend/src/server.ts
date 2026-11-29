import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 * Inject runtime `GEBEYA_API_URL` / `API_URL` into HTML when configured for deployment.
 */
app.use((req, res, next) => {
  const configuredApiUrl =
    process.env['GEBEYA_API_URL'] ||
    process.env['PUBLIC_API_URL'] ||
    process.env['API_URL'] ||
    '';

  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) return next();
      if (
        configuredApiUrl &&
        response.headers.get('content-type')?.includes('text/html')
      ) {
        const html = await response.text();
        const escaped = configuredApiUrl.replace(/"/g, '&quot;');
        const injected = html.replace(
          '</head>',
          `<script>window.__GEBEYA_API_URL__="${escaped}";</script></head>`,
        );
        const headers = new Headers(response.headers);
        headers.delete('content-length');
        const patched = new Response(injected, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
        return writeResponseToNodeResponse(patched, res);
      }
      return writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
