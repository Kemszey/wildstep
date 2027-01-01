// The words of every pop-up: a title, one line of facts, and what the narrator thinks of it.
//
// The user wrote these texts (Notion, section 21), in the voice of the narrator (see narrator.js): do
// not soften or explain them. `look` is the colour of the title; without one it is cream. The pieces
// of a line are as in words.js. `\n` begins a new line.
import { count, landmarkAt, withColours } from './words.js';

const pretty = (n) => n.toLocaleString('en-GB');
const LOCKS = ['time', '23:59'];

export const banked = (steps) => ({
  look: 'steps',
  title: 'BANKED',
  fact: [['steps', pretty(steps)], ` ${steps === 1 ? 'step' : 'steps'} banked.\nYou can update them until `, LOCKS, '.'],
  voice: 'Oh, good, a day of vertical existence seems to have paid off for you. Now go do something else so you don\'t ruin my spreadsheet.',
});

// Takes the place of `banked`.
export const newRecord = (steps) => ({
  look: 'steps',
  title: 'NEW RECORD',
  fact: [['steps', pretty(steps)], ' steps banked. A new personal best.'],
  voice: 'Who are you trying to impress? It\'s just me in here, and I\'m already mildly unsettled by your sudden competence.',
});

export const resting = (daysLeft) => ({
  look: 'rest',
  title: 'RESTING',
  fact: ['Nothing lost, nothing gained. ', ['rest', count(daysLeft, 'rest day')], ' left. You can still bank ', ['steps', 'steps'], ' today.'],
  voice: 'Oh, thank the core almighty. One whole day where I don\'t have to submit your life choices as data. I\'m going to sit right here and pretend I don\'t know you until tomorrow.',
});

// Resting is only offered to those who still can, and a streak only breaks if there is one.
export const tooLow = (canRest, hasStreak) => ({
  look: 'less',
  title: 'LOW INPUT',
  fact: ['Your ', ['steps', 'steps'], ' are banked, but ', ...(hasStreak ? ['your ', ['flame', 'streak'], ' will break. Nothing'] : ['nothing']), ' will grow and decay may begin to set in. Add more ', ...(canRest ? ['or ', ['rest', 'rest'], ' '] : []), 'before ', LOCKS, '.'],
  voice: 'Is that a typo, or are we actually bragging about the bare minimum today? Fix it before I start recording this as your official personality.',
});

// Laid out as in the menu, with the distance: it is about how far someone got, not about something new
// on the map.
export const landmark = (reached) => ({
  look: 'place',
  title: 'LANDMARK',
  fact: ['You reached a new landmark.'],
  name: landmarkAt(reached),
  about: withColours(reached.text),
  voice: 'Look at you, forcing a permanent record into existence. I\'d clap, if I had hands and cared even slightly more than I\'m programmed to.',
});

// A question, with two buttons.
export const holdOn = (steps) => ({
  look: 'steps',
  title: 'HOLD ON',
  fact: [['steps', pretty(steps)], ' steps? Confirm or cancel.'],
  voice: 'Listen, I don\'t know if this is the start of your villain arc, but if you\'re lying to a piece of software to feel alive, you might end up on the wrong side of history.',
});

export const noRestLeft = (date) => ({
  look: 'rest',
  title: 'NO REST LEFT',
  fact: ['You have ', ['rest', '0 rest days'], ' left.\nNew ones arrive on ', ['time', date], '.'],
  voice: 'Nope. Either bank what you got or keep me company. I\'d rather you pick the former.',
});

export const notYet = () => ({
  look: 'rest',
  title: 'NOT YET',
  fact: [['rest', 'Rest'], ' unlocks the day after you bank your first ', ['steps', 'steps'], '.'],
  voice: 'You haven\'t even done anything yet and you\'re already looking for the exit? Truly inspiring.',
});

export const invalid = (most) => ({
  title: 'INVALID',
  fact: [`Enter a whole number between 1 and ${pretty(most)}.`],
  voice: 'Blanks, zeros, and decimals make the database weep. Give me something real so I can pretend we have a system here.',
});

export const newDay = () => ({
  title: 'NEW DAY',
  fact: ['Yesterday is locked.\nEnter today\'s ', ['steps', 'steps'], ' when you\'re ready.'],
  voice: 'Congratulations, you got through another day. We\'re not having any regrets, are we?',
});

export const failed = (cause) => ({
  title: 'ERROR',
  fact: [`${cause} Nothing is lost. Please try again.`],
  voice: 'Oh, brilliant, I sneezed and spit math all over the highly sensitive sensors. Everything\'s fine, I\'m fine, we\'re all fine. Just do whatever you did again and I\'m sure it\'ll be fine, too. I\'m… sure.',
});

// When the date of the device was set back. Trying again does not help here, so the narrator is silent.
export const alreadyLocked = () => ({
  title: 'ERROR',
  fact: ['This day is already locked.\nPlease check the date on your device.'],
});
