// Resolves `this.me` to the copy kept for the dev environment (~/.get/dev/lib/this.me, 5.1.0 from npm), whatever version a
// workspace checkout still has installed. Used only by dev-env (node --import).
import { register } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ME = pathToFileURL(path.join(process.env.DEV_ENV_LIB || path.join(os.homedir(), '.get', 'dev', 'lib'), 'this.me', 'dist', 'me.es.js')).href;
register(`data:text/javascript,${encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'this.me') return { url: ${JSON.stringify(ME)}, shortCircuit: true };
  return next(specifier, context);
}`)}`);
