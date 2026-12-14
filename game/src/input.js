// input.js — mouse hover/click and full keyboard control: arrows or
// WASD move the cursor, Enter confirms, 1/2/3 pick actions, T shows
// enemy threat, U undoes a move, H help, M mute, Esc cancels.

export function attachInput(canvas, state, api) {
  const toGame = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const p = toGame(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    api.onHover(p.x, p.y);
  });

  canvas.addEventListener('mousedown', (event) => {
    const p = toGame(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    api.onClick(p.x, p.y);
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    api.onCancel();
  });

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      event.preventDefault();
    }
    api.onKey(k, event.key);
  });
}
