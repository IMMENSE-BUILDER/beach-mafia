import { createElement, Save, Trash2, TriangleAlert, type IconNode } from 'lucide';
import { career, DIFFICULTY, type DifficultyId } from './career';
import { latest, slots, type Slot } from './save';
import { money } from './util';

const ic = (n: IconNode) => { const e = createElement(n); e.setAttribute('class', 'ic'); return e.outerHTML; };
const name = (id: string) => (id === 'auto' ? 'Autosave' : `Slot ${id}`);
const when = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const info = (s: Slot) => s.state === 'ok' ? `Day ${s.data.day}, ${money(s.data.clean)} clean. ${DIFFICULTY[s.data.difficulty]?.name ?? 'Standard'}, ${when(s.data.at)}` : s.state === 'bad' ? s.why : 'Empty';

export type TitleView = 'home' | 'new' | 'load';
export function titleHtml(view: TitleView, notice: string, armed: string) {
  const note = notice ? `<p class="notice">${ic(TriangleAlert)} ${notice}</p>` : '';
  if (view === 'new') return `<p>Choose a difficulty.</p><div class="picks">${(Object.keys(DIFFICULTY) as DifficultyId[]).map((d) => `<button data-act="new:${d}"><b>${DIFFICULTY[d].name}</b><span>${DIFFICULTY[d].text}</span></button>`).join('')}</div><button data-act="title:home">Back</button>`;
  if (view === 'load') return `<p>Choose a save.</p>${note}<div class="slots">${slots().map((s) => row(s, armed, false)).join('')}</div><button data-act="title:home">Back</button>`;
  const l = latest(), any = slots().some((s) => s.state !== 'empty');
  return `<p>Run legitimate beach businesses by day. Bring in contraband by night. Keep the heat down.</p>${note}
    <div class="main">${l ? `<button class="go" data-act="load:${l.id}">Continue</button><small>${name(l.id)}. ${info(l)}</small>` : ''}<button class="${l ? '' : 'go'}" data-act="title:new">New game</button>${any ? '<button data-act="title:load">Load game</button>' : ''}</div>
    <dl><div><dt>Move</dt><dd>WASD or right-drag</dd></div><div><dt>Zoom</dt><dd>Mouse wheel</dd></div><div><dt>Rotate view</dt><dd>Q and E</dd></div><div><dt>Rotate building</dt><dd>R</dd></div><div><dt>Take the wheel</dt><dd>B</dd></div><div><dt>Pause</dt><dd>Space</dd></div></dl>`;
}

/** `armed` is the action waiting for a second click. */
function row(s: Slot, armed: string, inGame: boolean) {
  const ask = (act: string, label: string, sure: string, title: string) => `<button data-act="${act}" title="${title}" class="${armed === act ? 'sure' : ''}">${armed === act ? sure : label}</button>`;
  return `<div class="slot"><div><b>${name(s.id)}</b><span class="${s.state === 'bad' ? 'r' : ''}">${info(s)}</span></div><div class="acts">
    ${inGame && s.id !== 'auto' ? (s.state === 'empty' ? `<button data-act="save:${s.id}" title="Save here">${ic(Save)}</button>` : ask(`save:${s.id}`, ic(Save), 'Replace?', 'Save here')) : ''}
    ${s.state === 'ok' ? (inGame ? ask(`load:${s.id}`, 'Load', 'Leave game?', 'Load this save') : `<button class="go" data-act="load:${s.id}">Load</button>`) : ''}
    ${s.state !== 'empty' ? ask(`erase:${s.id}`, ic(Trash2), 'Delete?', 'Delete this save') : ''}</div></div>`;
}

export function saveMenu(armed: string) {
  return `<label>Saved games</label><div class="slots">${slots().map((s) => row(s, armed, true)).join('')}</div><p>The game also saves itself every morning at 06:00.</p>
    <label>Difficulty: ${DIFFICULTY[career.difficulty].name}</label><button data-act="quit" class="${armed === 'quit' ? 'sure' : ''}">${armed === 'quit' ? 'Unsaved progress will be lost. Leave?' : 'Leave to title screen'}</button>`;
}
