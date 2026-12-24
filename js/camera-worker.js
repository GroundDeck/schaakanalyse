// Rekenwerk van de camera, buiten de pagina om zodat het bord en de knoppen vloeiend blijven.
// Elk bericht { image, pos, H?, reject? } levert precies één antwoord op (zie BoardTracker.frame).
// Met read: true wordt de hele stelling van het bord gelezen in plaats van gevolgd.
import { BoardTracker } from '../lib/board-tracker.js';
import { readPosition } from '../lib/board-guess.js';

const tracker = new BoardTracker();
self.onmessage = ({ data: { image, pos, H, reject, read } }) => {
  try {
    if (read) {
      tracker.state = null; // straks is de stelling anders: opnieuw zoeken
      tracker.search = null;
      return self.postMessage({ state: 'read', found: readPosition(image) });
    }
    if (reject) tracker.reject(...reject);
    if (H) tracker.place(image, H); // zelf aangewezen hoeken
    self.postMessage(tracker.frame(image, pos));
  } catch (e) {
    self.postMessage({ state: 'error', read, H: null, message: String(e) });
  }
};
