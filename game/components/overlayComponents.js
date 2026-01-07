// Overlay components
import { h } from '../mf.js';
import { Button } from './formComponents.js';

export function GameOverOverlay({ title='GAME OVER', message='You have no lives left!', onRestart }) {
  return h('div', { class:'game-over-overlay', key:'game-over-overlay-singleton' },
    h('div', { class:'game-over-content', key:'game-over-content-singleton' },
      h('h2', { key:'game-over-title' }, title),
      h('p', { key:'game-over-message' }, message),
      h('div', { class:'button-row', key:'game-over-button-row' },
        Button({ label: 'Back to Lobby', onclick: onRestart })
      )
    )
  );
}

export function LeaveConfirmOverlay({ onConfirm, onCancel }) {
  return h('div', { class:'game-over-overlay' },
    h('div', { class:'game-over-content' },
      h('h2', {}, 'Leave Game?'),
      h('p', {}, 'Are you sure you want to leave the game?'),
      h('div', { class:'button-row' },
        Button({ label: 'Cancel', onclick: onCancel, kind: 'primary' }),
        Button({ label: 'Leave', onclick: onConfirm, kind: 'danger' })
      )
    )
  );
}
