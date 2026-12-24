// Rekenwerk van de camera, buiten de pagina om zodat het bord en de knoppen vloeiend blijven.
// Elk bericht { image, pos, H?, reject? } levert precies één antwoord op (zie BoardTracker.frame).
import { BoardTracker } from '../lib/board-tracker.js';

const tracker = new BoardTracker();
self.onmessage = ({ data: { image, pos, H, reject } }) => {
  try {
    if (reject) tracker.reject(...reject);
    if (H) tracker.place(image, H); // zelf aangewezen hoeken
    self.postMessage(tracker.frame(image, pos));
  } catch (e) {
    self.postMessage({ state: 'error', H: null, message: String(e) });
  }
};
