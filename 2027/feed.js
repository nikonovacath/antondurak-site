import { confirmDelete } from './confirm-delete.js';
const $ = selector => document.querySelector(selector);
const feed = $('#feed'), form = $('form');
const endpoint = 'https://uddowslmpvazrvsfogzq.supabase.co/functions/v1/feed-2027?action=';
const browserKey = 'feed-owner-2027';
function identity(create) {
  try {
    let owner = localStorage.getItem(browserKey);
    if (!owner && create) {
      owner = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('');
      localStorage.setItem(browserKey,owner);
    }
    return owner || '';
  } catch {
    if (create) throw new Error('Включи хранение данных сайта, чтобы потом можно было удалить запись.');
    return '';
  }
}
async function request(action, data) {
  const token = identity(action === 'publish');
  const response = await fetch(endpoint + action, {
    method:'POST', headers:{'x-feed-token':token},
    body:data instanceof FormData ? data : JSON.stringify(data),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
const gamePublished = Date.parse('2026-12-31T12:57:02Z');
let hasMore = false;
let posts = [], generation = 0, busy = false;
const morePosts = element('button','Показать ещё',{className:'link',hidden:true});
feed.after(morePosts);
const loader = feed.querySelector(".feed-loader");
async function load(reset = true) {
  if (!reset && busy) return;
  const current = ++generation;
  busy = true;
  morePosts.hidden = true;
  if (reset && !posts.length && loader && !loader.isConnected) feed.append(loader);
  try {
    const page = await request('list',{offset:reset ? 0 : posts.length,oldest});
    if (generation !== current) return;
    if (reset) posts = [];
    const ids = new Set(posts.map(p=>p.id));
    posts.push(...page.filter(p=>!ids.has(p.id)));
    hasMore = page.length >= 20;
    render();
    morePosts.textContent = 'Показать ещё';
    morePosts.onclick = () => load(false);
    morePosts.hidden = !hasMore;
  } catch {
    if (generation !== current) return;
    if (!posts.length) render();
    loader?.remove();
    morePosts.textContent = 'Не удалось загрузить записи. Повторить';
    morePosts.onclick = () => load(reset);
    morePosts.hidden = false;
  } finally { if (generation === current) busy = false; }
}
new IntersectionObserver(entries=>{
  if (entries[0].isIntersecting && morePosts.textContent === 'Показать ещё') load(false);
}).observe(morePosts);
let oldest = false;
function element(tag, text, props = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  return Object.assign(node, props);
}
function closeMenus() {
  document.querySelectorAll('#orders,.actions').forEach(menu => menu.hidden = true);
  document.querySelectorAll('[aria-expanded]').forEach(button => button.ariaExpanded = 'false');
}
function toggle(button, menu) {
  const open = menu.hidden;
  closeMenus();
  menu.hidden = !open;
  button.ariaExpanded = String(open);
}
document.addEventListener('click', e => {
  if (!e.target.closest('#order,.more')) closeMenus();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });
$('#order').onclick = () => toggle($('#order'), $('#orders'));
function sort(reverse) {
  oldest = reverse;
  $('#order span').textContent = oldest ? 'Сначала старые' : 'Сначала новые';
  load();
}
$('#orders button').onclick = () => sort(false);
$('#orders button:last-child').onclick = () => sort(true);

function fitPhoto(img, container = img) {
  const size = () => container.style.setProperty('--ratio', img.naturalWidth / img.naturalHeight);
  img.addEventListener('load', size);
  if (img.naturalHeight) size();
  return img;
}
function card(post) {
  const item = element('article');
  if (post.photo) item.append(fitPhoto(element('img','',{src:post.photo,loading:'lazy',className:'photo',alt:post.title})));
  item.append(element('h2',post.title));
  if (post.body) {
    const p = element('p');
    for (const part of post.body.split(/(https?:\/\/[^\s]+)/gi)) {
      p.append(/^https?:\/\//i.test(part) ? element('a',part,{href:part}) : part);
    }
    item.append(p);
  }
  const foot = element('footer');
  const date = new Date(post.date);
  const day = date.toLocaleDateString('ru',{day:'numeric', month:'long'});
  const time = date.toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
  foot.append(element('time',time + ', ' + day + ' ' + date.getFullYear(),{dateTime:post.date}));
  if (post.mine) {
    const more = element('button','',{className:'more',ariaLabel:'Действия с записью',ariaExpanded:'false'});
    const actions = element('div','',{className:'actions',hidden:true});
    more.onclick = () => toggle(more,actions);
    const remove = element('button');
    remove.append(element('img','',{src:'trash.svg',alt:''}), 'Удалить');
    remove.onclick = async () => {
      if (!await confirmDelete(more)) return;
      try { await request('delete',{id:post.id}); posts = posts.filter(p=>p!==post); render(); }
      catch { alert('Не получилось удалить запись.'); }
    };
    actions.append(remove);
    foot.append(more,actions);
  }
  item.append(foot);
  return item;
}
function render() {
  // Карточка не входит в пагинацию серверных записей.
  const cards = posts.map(card);
  const index = posts.findIndex(post => oldest
    ? Date.parse(post.date) > gamePublished
    : Date.parse(post.date) < gamePublished);
  if (index >= 0 || !hasMore || !posts.length) {
    const game = element('article');
    game.append(
      element('img', '', {src:'./boar.png', className:'boar', alt:'Кабанчик'}),
      element('h2', 'Привет! Это самое...'),
      element('p', 'Короче. Новый год — новый дебильный прикол.\nС наступающим, короче. Это тебе...'),
      element('a', 'Перейти в игру', {href:'/2027/game/', className:'primary'})
    );
    cards.splice(index < 0 ? cards.length : index, 0, game);
  }
  feed.replaceChildren(...cards);
}
const preview = $('#preview'), upload = $('#upload'), add = $('#add');
fitPhoto($('#preview>img'), preview);
function clearImage() {
  const img = $('#preview>img');
  if (img.src) URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  preview.hidden = true;
  upload.hidden = false;
  form.elements.photo.value = '';
}
function compose(open) {
  clearImage();
  form.reset();
  $('[role=alert]').textContent = '';
  form.hidden = !open;
  add.textContent = open ? 'Отменить' : 'Добавить запись';
}
add.onclick = () => compose(form.hidden);
$('#removePhoto').onclick = clearImage;
form.elements.photo.onchange = () => {
  const file = form.elements.photo.files[0];
  if (!file) return;
  $('#preview>img').src = URL.createObjectURL(file);
  preview.hidden = false;
  upload.hidden = true;
};
// Twice the displayed dimensions for high-density screens. Never upscale.
async function compressPhoto(file) {
  const img = $('#preview>img');
  await img.decode();
  if (file.type === 'image/gif') return file;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const encode = (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  let best = file;
  for (const quality of [.86, .78, .70]) {
    let blob = await encode('image/webp', quality);
    // Some mobile browsers return PNG for unsupported encoders.
    if (blob?.type === 'image/png' && file.type === 'image/jpeg') {
      blob = await encode('image/jpeg', quality);
    }
    if (blob && blob.size < best.size) best = blob;
    if (best.size <= 200 * 1024 || blob?.type === 'image/png') break;
  }
  return best;
}
form.onsubmit = async e => {
  e.preventDefault();
  const file = form.elements.photo.files[0];
  const post = { title:form.elements.title.value.trim(), body:form.elements.body.value.trim(), date:new Date().toISOString() };
  const submit = $('form .primary');
  submit.disabled = add.disabled = $('#removePhoto').disabled = true;
  submit.textContent = 'Сохраняю…';
  let processing = !!file;
  try {
    if (file) post.photo = await compressPhoto(file);
    processing = false;
    const payload = new FormData();
    payload.set('title',post.title);
    payload.set('body',post.body);
    if (post.photo) payload.set('photo',post.photo,'image');
    const created = await request('publish',payload);
    posts.unshift(created);
    render();
    compose(false);
    sort(false);
    document.querySelector('nav').scrollIntoView();
  } catch (error) {
    const messages = {
      413:'Картинка слишком большая. Выбери файл поменьше.',
      415:'Подойдёт картинка в формате JPEG, PNG, GIF или WebP.',
      429:'Слишком много записей. Попробуй через минуту.',
    };
    $('[role=alert]').textContent = processing ? 'Не получилось прочитать картинку. Выбери другую.'
      : messages[error.message] || (error.message.startsWith('Включи') ? error.message : 'Не удалось сохранить запись. Попробуй ещё раз.');
  } finally {
    submit.disabled = add.disabled = $('#removePhoto').disabled = false;
    submit.textContent = 'Опубликовать';
  }
};
load();
window.addEventListener('pageshow', event => { if (event.persisted) load(); });
