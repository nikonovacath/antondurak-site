const dialog = document.querySelector('#delete-post');
dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
dialog.querySelector('[data-delete]').onclick = () => dialog.close('delete');
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right ||
      event.clientY < r.top || event.clientY > r.bottom) dialog.close();
};

export function confirmDelete(trigger) {
  trigger.focus({preventScroll:true});
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'delete'), {once:true});
  });
}
