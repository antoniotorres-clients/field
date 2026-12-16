// Public configuration. Nothing here is secret: tokens are pasted by the user at runtime.
import { tx } from './i18n.js';

// URL of the deployed relay Worker (worker/relay.js), without a trailing slash.
// Left empty until the Worker is deployed; the page then asks for it on the Connect form.
export const RELAY_URL = 'https://kobo-relay.atorresferreira.workers.dev';

export const KOBO_SERVER_LABEL = tx`Servidor UE do KoboToolbox`;

// Shared login (gate.js): only a salted hash, never the credentials. README says how to change it.
export const LOGIN = { salt: 'b4dc7c6d64c1ccc0b3047109c63bdd3d', hash: 'c19cf229dcc2839f97ee1d3b0bb8d97e3de4837d4d03025de4d93617d06a77c7' };
