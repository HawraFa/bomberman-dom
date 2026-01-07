import { createElement } from '../../framework/index.js';

export function ErrorPage({ path = '' } = {}) {
  return createElement('section', { className: 'page-card' }, [
    createElement('div', { className: 'page-header' }, [
      createElement('h2', { className: 'page-title', textContent: 'Something went wrong' }),
      createElement('span', { className: 'status-badge error', textContent: 'Error' })
    ]),
    createElement('p', { className: 'page-description', textContent: 'An unexpected error occurred.' }),
    path ? createElement('p', { className: 'page-description' }, [
      createElement('span', { className: 'code-inline', textContent: `Route: ${path}` })
    ]) : null,
    createElement('div', { className: 'page-actions' }, [
      createElement('a', { href: '#/', className: 'btn btn-primary', textContent: 'Go to Home' })
    ])
  ]);
}
