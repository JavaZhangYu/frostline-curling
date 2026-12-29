// Mouse and keyboard input, gathered in one place. The main loop reads the
// snapshot each frame; nothing here knows about the game rules.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    pressed: false, // went down this frame
    released: false, // came up this frame
    wheel: 0,
  };

  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
  }

  canvas.addEventListener('pointermove', toLocal);
  canvas.addEventListener('pointerdown', (e) => {
    toLocal(e);
    if (!input.mouseDown) input.pressed = true;
    input.mouseDown = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => {
    if (input.mouseDown) input.released = true;
    input.mouseDown = false;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheel += Math.sign(e.deltaY);
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Space' && !input.mouseDown) input.pressed = true;
    if (e.code === 'Space') input.mouseDown = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') {
      input.released = true;
      input.mouseDown = false;
    }
  });

  return {
    input,
    down: (code) => keys.has(code),
    endFrame() {
      input.pressed = false;
      input.released = false;
      input.wheel = 0;
    },
  };
}
