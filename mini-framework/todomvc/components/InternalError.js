import { createElement } from '../../framework/index.js';

export function InternalError({ path = '' } = {}) {
  return createElement('section', { className: 'page-card' }, [
    createElement('div', { className: 'page-header' }, [
      createElement('h2', { className: 'page-title', textContent: 'Internal Server Error' }),
      createElement('span', { className: 'status-badge error', textContent: '500 Internal Server Error' })
    ]),
    createElement('p', { className: 'page-description', textContent: 'The server encountered an internal error or misconfiguration and was unable to complete your request.' }),
    path ? createElement('p', { className: 'page-description' }, [
      createElement('span', { className: 'code-inline', textContent: `Route: ${path}` })
    ]) : null,
    createElement('div', { className: 'page-actions' }, [
      createElement('a', { href: '#/', className: 'btn btn-primary', textContent: 'Go to Home' })
    ])
  ]);
}