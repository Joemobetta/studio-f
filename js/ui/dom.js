/* Studio F: small DOM helpers shared by the UI modules. */

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/* Create an element: el('button', { class: 'x', 'data-step': 3 }, 'Text') */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/* Fire on touch/mouse down for low latency, and on Enter/Space or screen-reader click. */
export function onTap(button, handler) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    handler(event);
  });
  button.addEventListener('click', (event) => {
    if (event.detail === 0) handler(event);
  });
}

/* Show a short message at the bottom of the screen. */
let toastTimer = null;
export function toast(message, ms = 2200) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('is-on'), ms);
}

/* Two-step confirm for destructive buttons. First click arms, second click runs. */
export function armButton(button, armedLabel, action, ms = 3200) {
  const original = button.dataset.label || button.textContent;
  button.dataset.label = original;
  let timer = null;
  const reset = () => {
    button.textContent = original;
    button.classList.remove('is-armed');
    delete button.dataset.armed;
    clearTimeout(timer);
    timer = null;
  };
  button.addEventListener('click', () => {
    if (button.dataset.armed === '1') {
      reset();
      action();
      return;
    }
    button.dataset.armed = '1';
    button.textContent = armedLabel;
    button.classList.add('is-armed');
    clearTimeout(timer);
    timer = setTimeout(reset, ms);
  });
  return reset;
}

/* Fill part of a range slider's track with the accent colour. */
export function paintRange(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const value = Number(input.value);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--fill', `${pct}%`);
}
