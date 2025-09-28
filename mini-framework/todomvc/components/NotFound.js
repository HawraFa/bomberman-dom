import { createElement } from '../../framework/index.js';

export function NotFound({ path = '' } = {}) {
  return createElement('section', { className: 'page-card' }, [
    createElement('div', { className: 'page-header' }, [
      createElement('h2', { className: 'page-title', textContent: 'Page not found' }),
      createElement('span', { className: 'status-badge notfound', textContent: '404 Not Found' })
    ]),
    createElement('p', { className: 'page-description', textContent: 'The page you are looking for doesn\'t exist or has been moved.' }),
    path ? createElement('p', { className: 'page-description' }, [
      createElement('span', { className: 'code-inline', textContent: `Route: ${path}` })
    ]) : null,
    createElement('div', { className: 'page-actions' }, [
      createElement('a', { href: '#/', className: 'btn btn-primary', textContent: 'Go to Home' })
    ])
  ]);
}
