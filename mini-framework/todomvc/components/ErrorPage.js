import { createElement } from '../../framework/index.js';

export function ErrorPage({ error } = {}) {
  const message = error?.message || 'An unexpected error occurred.';
  const stack = error?.stack || '';

  return createElement('section', { className: 'page-card' }, [
    createElement('div', { className: 'page-header' }, [
      createElement('h2', { className: 'page-title', textContent: 'Something went wrong' }),
      createElement('span', { className: 'status-badge error', textContent: 'Error' })
    ]),
    createElement('p', { className: 'page-description', textContent: message }),
    stack
      ? createElement('pre', { className: 'pre-stack', textContent: stack })
      : null,
    createElement('div', { className: 'page-actions' }, [
      createElement('a', { href: '#/', className: 'btn btn-primary', textContent: 'Go to Home' })
    ])
  ]);
}
