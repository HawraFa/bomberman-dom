let currentPath = window.location.hash.slice(1) || '/';
const listeners = [];

export function navigate(path) {
  currentPath = path;
  window.location.hash = path;
  notifyListeners();
}

export function onRouteChange(callback) {
  listeners.push(callback);
  // Immediately invoke the listener with the current path so initial
  // render happens on page load/refresh without waiting for hashchange.
  try {
    callback(currentPath);
  } catch (e) {
    // Swallow listener errors to avoid breaking other listeners.
    // Consumers should handle their own errors.
  }
}

export function getCurrentPath() {
  return currentPath;
}

function notifyListeners() {
  listeners.forEach(callback => callback(currentPath));
}

// Initialize router
window.addEventListener('hashchange', () => {
  currentPath = window.location.hash.slice(1) || '/';
  notifyListeners();
});

// Initial route
if (window.location.hash) {
  currentPath = window.location.hash.slice(1);
} else {
  navigate('/');
}