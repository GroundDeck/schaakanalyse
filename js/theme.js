// Bordkleuren en stukkensets. De keuze staat in de instellingen en geldt voor elk bord in de app.
import * as store from './store.js';

// De bekendste bordkleuren (zelfde soort tinten als op de grote schaaksites)
export const BOARDS = [
  { id: 'green', label: 'Groen', light: '#ebecd0', dark: '#739552' },
  { id: 'brown', label: 'Bruin', light: '#edd6b0', dark: '#b88762' },
  { id: 'blue', label: 'Blauw', light: '#eae9d2', dark: '#4b7399' },
  { id: 'icy', label: 'IJsblauw', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'purple', label: 'Paars', light: '#efefef', dark: '#8877b7' },
  { id: 'gray', label: 'Grijs', light: '#dcdcdc', dark: '#ababab' },
  { id: 'wood', label: 'Hout', light: '#e8c99b', dark: '#a6764a' },
];

export const PIECE_SETS = [
  { id: 'eigen', label: 'Helder (eigen set)' },
  { id: 'modern', label: 'Modern (zacht, dikke rand)' },
  { id: 'klassiek', label: 'Klassiek' },
  { id: 'chessnut', label: 'Chessnut (rond)' },
  { id: 'merida', label: 'Merida' },
];

export function applyTheme() {
  const b = BOARDS.find(x => x.id === store.setting('board')) || BOARDS[0];
  const root = document.documentElement;
  root.style.setProperty('--light-sq', b.light);
  root.style.setProperty('--dark-sq', b.dark);
  root.dataset.board = b.id;
  const p = PIECE_SETS.find(x => x.id === store.setting('pieces')) || PIECE_SETS[0];
  for (const s of PIECE_SETS) root.classList.toggle(`pieces-${s.id}`, s.id === p.id);
}

// Opties voor de keuzelijsten in de instellingen
export function boardOptions(sel) {
  return BOARDS.map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.label}</option>`).join('');
}
export function pieceOptions(sel) {
  return PIECE_SETS.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${p.label}</option>`).join('');
}
