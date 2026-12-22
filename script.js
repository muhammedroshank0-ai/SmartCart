const KEY = 'smartcart';          // saved data
const CACHE = 'smartcart-v2';     // bump this when files change
const MAX = 10000000;
const cats = ['Grocery', 'Dairy', 'Fruit & Veg', 'Snacks', 'Household', 'Personal care', 'Other'];
const offers = { none: 'No offer', percent: '% off', flat: '₹ off each item', bogo: 'Buy 1 Get 1', b2g1: 'Buy 2 Get 1' };
const units = { g: 0.001, kg: 1, ml: 0.001, L: 1 };

let data = emptyData();
let editId = null;

function emptyData() {
  return { budget: 0, cart: [], checklist: [], prices: [], history: [], gstOn: false, gstRate: 5, dark: false };
}
 
const $ = id => document.getElementById(id);
const val = id => $(id).value.trim() === '' ? NaN : Number($(id).value);
const round = n => Math.round(Number((n * 100).toFixed(6))) / 100;
const rs = n => (n < 0 ? '-' : '') + '₹' + Math.abs(n).toFixed(2);
const btn = (text, js) => `<button type="button" onclick="${js}">${text}</button>`;
const isNum = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const isText = s => typeof s === 'string' && s.trim() !== '';
const isPrice = n => isNum(n, 0.01, MAX);
const isQty = n => Number.isInteger(n) && isNum(n, 1, 999);

function esc(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function checkOffer(price, type, value) {
  if (!isPrice(price)) return 'Enter a valid price.';
  if (!Object.hasOwn(offers, type)) return 'Pick an offer.';
  if (type === 'percent' && !isNum(value, 0, 100)) return 'Discount must be 0 to 100%.';
  if (type === 'flat' && !isNum(value, 0, price)) return 'Amount off must be between 0 and the price.';
  return '';
}

function offerPrice(price, qty, type, value) {
  price = isNum(price, 0, MAX) ? price : 0;
  qty = isNum(qty, 0, 999) ? Math.floor(qty) : 0;
  value = Number.isFinite(value) ? Math.max(0, value) : 0;
  let total = price * qty;
  if (type === 'percent') total -= total * Math.min(value, 100) / 100;
  if (type === 'flat') total -= Math.min(value, price) * qty;
  if (type === 'bogo') total = price * (qty - Math.floor(qty / 2));
  if (type === 'b2g1') total = price * (qty - Math.floor(qty / 3));
  return round(total);
}

// throw away anything broken in saved data
function clean(saved) {
  const out = emptyData();
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  const list = (arr, ok) => Array.isArray(arr) ? arr.filter(x => x && Number.isFinite(x.id) && ok(x)) : [];
  const amount = n => isNum(n, 0, Number.MAX_SAFE_INTEGER);

  if (isNum(saved.budget, 0, MAX)) out.budget = saved.budget;
  if (isNum(saved.gstRate, 0, 100)) out.gstRate = saved.gstRate;
  out.gstOn = saved.gstOn === true;
  out.dark = saved.dark === true;
  out.cart = list(saved.cart, p => isText(p.name) && isPrice(p.price) && isQty(p.qty))
    .map(p => {
      const offer = checkOffer(p.price, p.offer, p.value) ? 'none' : p.offer;
      const category = cats.includes(p.category) ? p.category : 'Other';
      return { ...p, category, offer, value: Number.isFinite(p.value) ? p.value : 0 };
    });
  out.checklist = list(saved.checklist, c => isText(c.name));
  out.prices = list(saved.prices, x => isText(x.item) && isText(x.store) && isPrice(x.price));
  out.history = list(saved.history, h =>
    isText(h.date) && Array.isArray(h.items) &&
    h.items.every(i => i && isText(i.name) && isPrice(i.price) && isQty(i.qty) && amount(i.cost)) &&
    [h.subtotal, h.savings, h.rate, h.gst, h.total, h.budget].every(amount));
  return out;
}

function load() {
  try {
    data = clean(JSON.parse(localStorage.getItem(KEY)));
  } catch (e) {
    data = emptyData();
    alert("Saved data couldn't be read, starting fresh.");
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    alert("Couldn't save on this device.");
  }
  refresh();
}

function getBill() {
  let subtotal = 0;
  let savings = 0;
  const items = [];
  for (const p of data.cart) {
    const cost = offerPrice(p.price, p.qty, p.offer, p.value);
    items.push({ name: p.name, price: p.price, qty: p.qty, cost });
    subtotal = round(subtotal + cost);
    savings = round(savings + round(p.price * p.qty) - cost);
  }
  const rate = data.gstOn ? data.gstRate : 0;
  const gst = round(subtotal * rate / 100);
  const total = round(subtotal + gst);
  return { id: Date.now(), date: new Date().toLocaleString(), items, subtotal, savings, rate, gst, total, budget: data.budget };
}

function billHTML(bill) {
  let rows = '';
  for (const i of bill.items) {
    rows += `<li><span>${esc(i.name)} (${i.qty} × ${rs(i.price)})</span><span>${rs(i.cost)}</span></li>`;
  }
  return `<h2>SmartCart receipt</h2><p>${esc(bill.date)}</p><ul>${rows}</ul>
    <p>Subtotal: ${rs(bill.subtotal)}</p><p>GST (${bill.rate}%): ${rs(bill.gst)}</p>
    <h3>Total: ${rs(bill.total)}</h3><p>You saved: ${rs(bill.savings)}</p>`;
}

function showTotals() {
  const bill = getBill();
  const left = round(data.budget - bill.total);
  $('summary').innerHTML = `
    <p>Budget <b>${data.budget ? rs(data.budget) : 'Not set'}</b></p>
    <p>Subtotal <b>${rs(bill.subtotal)}</b></p>
    <p>GST <b>${rs(bill.gst)}</b></p>
    <p>Cart total <b>${rs(bill.total)}</b></p>
    <p>Total savings <b>${rs(bill.savings)}</b></p>
    <p>Remaining <b>${data.budget ? rs(left) : '-'}</b></p>`;
  $('warning').hidden = !data.budget || left >= 0;
  $('warning').textContent = 'Over budget by ' + rs(Math.abs(left)) + '!';
  $('receipt').innerHTML = billHTML(bill);
}

function showCart() {
  const text = $('search').value.trim().toLowerCase();
  const cat = $('filter').value;
  const sort = $('sort').value;
  const list = data.cart.filter(p => p.name.toLowerCase().includes(text) && (!cat || p.category === cat));
  if (sort === 'low') list.sort((a, b) => a.price - b.price);
  if (sort === 'high') list.sort((a, b) => b.price - a.price);

  let html = '';
  for (const p of list) {
    let deal = '';
    if (p.offer !== 'none') deal = ' | ' + offers[p.offer];
    if (p.offer === 'percent' || p.offer === 'flat') deal += ` (${p.value})`;
    html += `<li>
      <span><b>${esc(p.name)}</b><br>${p.category} | ${rs(p.price)}${deal}</span>
      <span>${btn('−', `changeQty(${p.id}, -1)`)} ${p.qty} ${btn('+', `changeQty(${p.id}, 1)`)}</span>
      <b>${rs(offerPrice(p.price, p.qty, p.offer, p.value))}</b>
      <span>${btn('Edit', `editItem(${p.id})`)} ${btn('Remove', `deleteItem(${p.id})`)}</span>
    </li>`;
  }
  $('cart').innerHTML = html || '<li>Cart is empty / nothing matches.</li>';
}

function showChecklist() {
  let html = '';
  for (const c of data.checklist) {
    html += `<li>
      <input type="checkbox" ${c.done ? 'checked' : ''} onchange="tick(${c.id})" aria-label="Bought">
      <span class="${c.done ? 'done' : ''}">${esc(c.name)}</span>
      ${btn('Remove', `del('checklist', ${c.id})`)}
    </li>`;
  }
  $('checklist').innerHTML = html;
}

function showPrices() {
  const list = [...data.prices].sort((a, b) =>
    a.item.toLowerCase().localeCompare(b.item.toLowerCase()) || a.price - b.price);
  let html = '';
  for (const x of list) {
    const group = list.filter(y => y.item.toLowerCase() === x.item.toLowerCase());
    const tag = group.length > 1 && x.price === Math.min(...group.map(y => y.price)) ? 'Lowest price' : '';
    html += `<li>
      <span>${esc(x.item)} at ${esc(x.store)}: ${rs(x.price)} <b class="result">${tag}</b></span>
      ${btn('Remove', `del('prices', ${x.id})`)}
    </li>`;
  }
  $('prices').innerHTML = html;
}

function showHistory() {
  let html = '';
  for (const h of data.history) {
    const over = h.budget > 0 && h.total > h.budget ? ' | Over budget' : '';
    html += `<li>
      <span>${esc(h.date)}<br>Total ${rs(h.total)} | Saved ${rs(h.savings)}${over}</span>
      <span>${btn('Print', `reprint(${h.id})`)} ${btn('Delete', `del('history', ${h.id})`)}</span>
    </li>`;
  }
  $('history').innerHTML = html || '<li>Nothing saved yet.</li>';
}

function refresh() {
  document.body.classList.toggle('dark', data.dark);
  $('darkBtn').textContent = data.dark ? 'Light mode' : 'Dark mode';
  showTotals();
  showCart();
  showChecklist();
  showPrices();
  showHistory();
}

function addProduct() {
  const offer = $('offer').value;
  const usesValue = offer === 'percent' || offer === 'flat';
  const item = {
    id: editId || Date.now(),
    name: $('name').value.trim(),
    price: round(val('price')),
    qty: val('qty'),
    category: $('category').value,
    offer,
    value: usesValue ? val('offerValue') : 0
  };
  const err = checkOffer(item.price, offer, item.value);
  if (!item.name || !isQty(item.qty) || err) return alert(err || 'Enter a name and a quantity from 1 to 999.');

  const i = data.cart.findIndex(p => p.id === editId);
  if (i === -1) data.cart.push(item);
  else data.cart[i] = item;
  $('productForm').reset();
  save();
}

function editItem(id) {
  const p = data.cart.find(x => x.id === id);
  if (!p) return refresh();
  editId = id;
  $('name').value = p.name;
  $('price').value = p.price;
  $('qty').value = p.qty;
  $('category').value = p.category;
  $('offer').value = p.offer;
  $('offerValue').value = p.value;
  $('formTitle').textContent = 'Edit product';
  $('saveBtn').textContent = 'Save changes';
  $('productForm').scrollIntoView();
}

function changeQty(id, step) {
  const p = data.cart.find(x => x.id === id);
  if (!p) return refresh();
  p.qty = Math.min(999, Math.max(1, p.qty + step));
  if (editId === id) $('qty').value = p.qty;
  save();
}

function del(list, id) {
  data[list] = data[list].filter(x => x.id !== id);
  save();
}

function deleteItem(id) {
  if (editId === id) $('productForm').reset();
  del('cart', id);
}

function tick(id) {
  const c = data.checklist.find(x => x.id === id);
  if (!c) return refresh();
  c.done = !c.done;
  save();
}

function addCheck() {
  const name = $('checkName').value.trim();
  if (!name) return alert('Type an item first.');
  data.checklist.push({ id: Date.now(), name, done: false });
  $('checkForm').reset();
  save();
}

function addStorePrice() {
  const item = $('storeItem').value.trim();
  const store = $('storeName').value.trim();
  const price = round(val('storePrice'));
  if (!item || !store || !isPrice(price)) return alert('Fill in product, store and a valid price.');
  data.prices = data.prices.filter(x =>
    x.item.toLowerCase() !== item.toLowerCase() || x.store.toLowerCase() !== store.toLowerCase());
  data.prices.push({ id: Date.now(), item, store, price });
  $('storeForm').reset();
  save();
}

function compareUnits() {
  const a = $('unitA').value;
  const b = $('unitB').value;
  const priceA = val('priceA'), priceB = val('priceB');
  const sizeA = val('sizeA'), sizeB = val('sizeB');
  const okSize = n => Number.isFinite(n) && n > 0;
  const isWeight = u => u === 'g' || u === 'kg';

  if (!isPrice(priceA) || !isPrice(priceB) || !okSize(sizeA) || !okSize(sizeB) || !units[a] || !units[b]) {
    $('unitResult').textContent = 'Prices and sizes must be above 0.';
    return;
  }
  if (isWeight(a) !== isWeight(b)) {
    $('unitResult').textContent = "Can't compare weight with volume.";
    return;
  }
  const x = priceA / (sizeA * units[a]);
  const y = priceB / (sizeB * units[b]);
  const per = isWeight(a) ? 'kg' : 'L';
  let msg = x < y ? 'Pack A is better.' : 'Pack B is better.';
  if (Math.abs(x - y) <= Math.max(x, y) * 1e-9) msg = 'Both are the same.';
  $('unitResult').textContent = `A: ${rs(x)}/${per}, B: ${rs(y)}/${per}. ${msg}`;
}

function calcDiscount() {
  const price = val('dPrice');
  const percent = val('dPercent');
  const err = checkOffer(price, 'percent', percent);
  if (err) return $('discountResult').textContent = err;
  const pay = offerPrice(price, 1, 'percent', percent);
  $('discountResult').textContent = `Pay ${rs(pay)}, you save ${rs(round(price - pay))}.`;
}

function calcBogo() {
  const price = val('bPrice');
  const qty = val('bQty');
  if (!isPrice(price) || !isQty(qty)) return $('bogoResult').textContent = 'Check price and quantity.';
  const pay = offerPrice(price, qty, 'bogo', 0);
  $('bogoResult').textContent =
    `Pay ${rs(pay)}. Free items: ${Math.floor(qty / 2)}. You save ${rs(round(price * qty - pay))}.`;
}

function compareOffers() {
  const price = val('oPrice');
  const qty = val('oQty');
  const t1 = $('typeA').value;
  const t2 = $('typeB').value;
  const err = checkOffer(price, t1, val('valueA')) || checkOffer(price, t2, val('valueB'));
  if (err || !isQty(qty)) return $('offerResult').textContent = err || 'Quantity must be 1 to 999.';

  const a = offerPrice(price, qty, t1, val('valueA'));
  const b = offerPrice(price, qty, t2, val('valueB'));
  let msg = `${a < b ? 'A' : 'B'} is cheaper by ${rs(round(Math.abs(a - b)))}.`;
  if (a === b) msg = 'Both cost the same.';
  $('offerResult').textContent = `A: ${rs(a)}, B: ${rs(b)}. ${msg}`;
}

function printCart() {
  if (!data.cart.length) return alert('Cart is empty.');
  $('receipt').innerHTML = billHTML(getBill());
  window.print();
}

function reprint(id) {
  const old = data.history.find(h => h.id === id);
  if (!old) return refresh();
  $('receipt').innerHTML = billHTML(old);
  window.print();
}

function finishTrip() {
  if (!data.cart.length) return alert('Cart is empty.');
  if (!confirm('Save this trip and clear the cart?')) return;
  data.history.unshift(getBill());
  data.cart = [];
  $('productForm').reset();
  save();
}

function onSubmit(id, fn) {
  $(id).onsubmit = e => {
    e.preventDefault();
    fn();
  };
}

function showSettings() {
  $('budget').value = data.budget || '';
  $('gstOn').checked = data.gstOn;
  $('gstRate').value = data.gstRate;
}

function start() {
  load();
  for (const c of cats) {
    $('category').add(new Option(c));
    $('filter').add(new Option(c));
  }
  for (const id of ['offer', 'typeA', 'typeB']) {
    for (const key in offers) $(id).add(new Option(offers[key], key));
  }
  for (const u in units) {
    $('unitA').add(new Option(u));
    $('unitB').add(new Option(u));
  }
  showSettings();

  onSubmit('budgetForm', () => {
    const budget = val('budget');
    if (!isNum(budget, 0, MAX)) return alert('Enter a valid budget.');
    data.budget = round(budget);
    save();
  });
  onSubmit('productForm', addProduct);
  onSubmit('checkForm', addCheck);
  onSubmit('storeForm', addStorePrice);
  onSubmit('unitForm', compareUnits);
  onSubmit('discountForm', calcDiscount);
  onSubmit('bogoForm', calcBogo);
  onSubmit('offerForm', compareOffers);

  $('productForm').onreset = () => {
    editId = null;
    $('formTitle').textContent = 'Add product';
    $('saveBtn').textContent = 'Add product';
  };
  $('search').oninput = showCart;
  $('filter').onchange = showCart;
  $('sort').onchange = showCart;
  $('printBtn').onclick = printCart;
  $('finishBtn').onclick = finishTrip;
  $('darkBtn').onclick = () => { data.dark = !data.dark; save(); };
  $('gstOn').onchange = () => { data.gstOn = $('gstOn').checked; save(); };
  $('gstRate').oninput = () => {
    const rate = val('gstRate');
    if (isNum(rate, 0, 100)) {
      data.gstRate = rate;
      save();
    }
  };
  $('gstRate').onchange = () => { $('gstRate').value = data.gstRate; };

  // keep two open tabs in sync
  window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    load();
    showSettings();
    refresh();
  });

  refresh();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('script.js').catch(() => console.log('Offline mode not available'));
  }
}

// same file runs as the service worker
function offlineSetup() {
  const files = ['./', 'index.html', 'style.css', 'script.js'];

  self.addEventListener('install', e => {
    self.skipWaiting();
    e.waitUntil(
      caches.open(CACHE)
        .then(c => Promise.all(files.map(f => c.add(f).catch(() => console.log('Not cached:', f)))))
        .catch(() => console.log('Cache unavailable'))
    );
  });

  self.addEventListener('activate', e => {
    // only remove SmartCart caches, other projects may share this domain
    e.waitUntil(
      caches.keys()
        .then(keys => Promise.all(keys
          .filter(k => (k === 'smartcart' || k.startsWith('smartcart-')) && k !== CACHE)
          .map(k => caches.delete(k))))
        .then(() => self.clients.claim())
    );
  });

  self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}));
        }
        return res;
      }).catch(async () => {
        const cache = await caches.open(CACHE);
        let saved = await cache.match(req, { ignoreSearch: true });
        if (!saved && req.mode === 'navigate') saved = await cache.match('index.html');
        return saved || Response.error();
      })
    );
  });
}

if (typeof document === 'undefined') offlineSetup();
else start();
