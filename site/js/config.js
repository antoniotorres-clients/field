// Public configuration. Nothing here is secret: tokens are pasted by the user at runtime.
import { tx } from './i18n.js';
import { EDITION_ID } from './edition.js';

// URL of the deployed relay Worker (worker/relay.js), without a trailing slash.
// Left empty until the Worker is deployed; the page then asks for it on the Connect form.
export const RELAY_URL = 'https://kobo-relay.atorresferreira.workers.dev';

export const KOBO_SERVER_LABEL = tx`Servidor UE do KoboToolbox`;

// Shared login of each edition (gate.js): only a salted hash, never the credentials. README says how to change it.
const LOGINS = {
  field: { salt: 'b4dc7c6d64c1ccc0b3047109c63bdd3d', hash: 'c19cf229dcc2839f97ee1d3b0bb8d97e3de4837d4d03025de4d93617d06a77c7' },
  bici: { salt: 'b52431263109291fe9756f830afefe12', hash: '40555d6d3f3859d3bfaf0b3fa1bb8b86352a71845f62c1c2bdd8a82ff8833621' },
};
export const LOGIN = LOGINS[EDITION_ID];
