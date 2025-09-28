export function on(element, event, handler) {
  element.addEventListener(event, handler);
}

export function off(element, event, handler) {
  element.removeEventListener(event, handler);
}

export function emit(element, event, detail) {
  const customEvent = new CustomEvent(event, { detail });
  element.dispatchEvent(customEvent);
}