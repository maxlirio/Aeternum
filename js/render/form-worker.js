import { drawForm } from './forms.js';

// Transfer only geometry. The live fracture also contains collision callbacks.
self.onmessage = ({data:{form,top,door,damage}}) => {
  const result = drawForm(form,top,door,1,damage);
  const buffers = [];
  for (const slot of Object.values(result)) {
    for (const key of ['pos','nor','uv']) {
      slot[key] = Float64Array.from(slot[key]);
      buffers.push(slot[key].buffer);
    }
  }
  self.postMessage(result,buffers);
};
