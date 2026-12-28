// Rekent samenvattingen opnieuw uit buiten de hoofd-thread, zodat de pagina ondertussen vlot blijft (zie js/store.js).
import { refreshedReview } from '../lib/analyse-game.js';

const openings = fetch(new URL('../data/openings.json', import.meta.url)).then(r => r.json()).catch(() => null);

self.onmessage = async ({ data }) => {
  let review = null;
  try { review = refreshedReview(data, await openings)?.review || null; } catch (e) { console.warn('Review bijwerken', data.id, e); }
  self.postMessage({ id: data.id, review });
};
