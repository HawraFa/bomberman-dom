// Form components
import { h } from '../mf.js';

export function TextInput({label, value, onInput, onKeyDown, placeholder, id, name, maxlength}){
  const generatedId = id || (label ? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}` : undefined);
  const inputProps = {
    id: generatedId,
    name: name || generatedId,
    value,
    placeholder: placeholder||'',
    oninput: (e)=>onInput && onInput(e.target.value),
    onkeydown: (e)=>onKeyDown && onKeyDown(e)
  };
  if (maxlength) {
    inputProps.maxlength = maxlength;
  }
  return h('div', { class:"col" },
    label ? h('label', { for: generatedId }, label) : null,
    h('input', inputProps)
  );
}

export function Button({label, onclick, kind='primary', disabled=false}){
  return h('button', { class: kind, onclick, disabled: disabled?true:null }, label);
}
