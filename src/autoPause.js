// AF-0279: which game states open the pause menu by themselves when the page is
// hidden (every device) or a phone turns to portrait (touch only). A window blur
// while the page stays visible never does (AF-0049).
//
// Each flag is a state where opening the menu would be wrong or pointless:
// - paused: the game is already frozen (the menu, its settings panel or a card
//   pick); the freeze started then, so `endFreeze` still covers the hidden span.
// - cheatPromptActive: the prompt froze the clock itself.
// - gameOver, leaving: pausing would strand the pending game-over transition.
// - demo: the Monsters reference demo has no pause menu; it holds no timers worth
//   saving.
// - tutorial: its P/Esc leaves to the main menu, so it has no pause to open.
export const AUTO_PAUSE_BLOCKERS = Object.freeze([
  'paused',
  'gameOver',
  'leaving',
  'tutorial',
  'demo',
  'cheatPromptActive',
]);

export function shouldAutoPause(scene) {
  if (!scene) return false;
  return !AUTO_PAUSE_BLOCKERS.some((flag) => scene[flag]);
}
