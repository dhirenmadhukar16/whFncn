/* WhiteFox Finance. Same-origin API, memory-only login, no third-party scripts. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { token: '', me: null, tab: 'overview', today: '', page: 0, total: 0, hasMore: false, version: 0, busy: false };
  const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0));
  const number = value => new Intl.NumberFormat('en-IN').format(Number(value || 0));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  const date = value => value ? new Intl.DateTimeFormat('en-IN', { day:'2-digit', month:'short', year:'numeric', timeZone:'Asia/Kolkata' }).format(new Date(value.length === 10 ? `${value}T06:00:00Z` : value)) : '—';
  const dateTime = value => value ? new Intl.DateTimeFormat('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kolkata' }).format(new Date(value)) : '—';
  const modeName = value => ({ CASH:'Cash', UPI:'UPI', DEBIT_CARD:'Debit card', CREDIT_CARD:'Credit card', CARD:'Card · type unspecified', ONLINE:'Online', STORE_CREDIT:'Store credit', WALLET:'Wallet' }[value] || String(value || 'Unspecified').replaceAll('_',' '));
  const showError = (message, id='error') => { $(id).textContent = message; $(id).hidden = !message; };
  const safeMessage = data => data?.message || data?.detail || data?.error;

  async function api(path, options={}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const headers = { Accept:'application/json', ...(state.token ? { Authorization:`Bearer ${state.token}` } : {}), ...(options.body ? { 'Content-Type':'application/json' } : {}) };
      const response = await fetch(path, { method:options.method || 'GET', headers, body:options.body ? JSON.stringify(options.body) : undefined, cache:'no-store', credentials:'same-origin', signal:controller.signal });
      if (!response.ok) {
        let data; try { data = await response.json(); } catch (_) {}
        if (response.status === 401 && state.token) signOut('Your session expired. Please sign in again.');
        throw new Error(safeMessage(data) || `Request failed (${response.status}). Please retry.`);
      }
      if (options.download) return await response.blob();
      if (response.status === 204) return null;
      const data = await response.json();
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The report took too long to load. Try a shorter date range or retry.');
      if (error instanceof TypeError) throw new Error('Cannot connect to the Finance backend. Check your connection and retry.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  function signOut(message='') {
    state.token='';state.me=null;state.version++;state.busy=false;
    $('app').hidden=true;$('login').hidden=false;$('password').value='';
    $('storeRows').replaceChildren();$('dayRows').replaceChildren();$('orderRows').replaceChildren();
    $('accountRows').replaceChildren();$('metrics').replaceChildren();$('detailBody').replaceChildren();
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    showError(message,'loginError');
  }

  function query(includeSearch=false) {
    const from=$('fromDate').value,to=$('toDate').value;
    const length=(Date.parse(`${to}T00:00:00Z`)-Date.parse(`${from}T00:00:00Z`))/86400000;
    if (!from || !to || !Number.isFinite(length) || length<0 || length>=366) throw new Error('Choose a valid date range of up to 366 days.');
    const params=new URLSearchParams({fromDate:from,toDate:to});
    if ($('store').value) params.set('storeId',$('store').value);
    if(includeSearch && $('search').value.trim()) params.set('search',$('search').value.trim());
    return params;
  }
  function setBusy(busy) {
    state.busy=busy;$('loading').hidden=!busy;
    $('refresh').disabled=busy;
    for(const id of ['exportDaily','exportOrders'])$(id).disabled=busy;
  }
  function updateTime() { $('updated').textContent=`Updated ${new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date())} IST`; }
  function empty(columns,text='No records for the selected dates.') { return `<tr><td class="empty" colspan="${columns}">${esc(text)}</td></tr>`; }
  const currencyCell=(value,strong=false) => `<td class="number${strong?' strong':''}">${money(value)}</td>`;
  function drawOverview(data) {
    if(data.version!==1 || !Array.isArray(data.stores))throw new Error('Deploy the Finance backend before using this panel.');
    const s=data.summary;
    const cards=[['Net bill total',money(s.net_sales),'Selected order bookings'],['Orders booked',number(s.order_count),'Active, non-cancelled bookings'],['Gross sales',money(s.gross_sale),'Garments + express + hangers'],['Discounts',money(s.discount),'Store + loyalty discounts'],['Customer receipts',money(s.received),'Selected payment dates'],['Current customer dues',money(s.current_due_on_booked_orders),'On selected bookings']];
    $('metrics').innerHTML=cards.map(c=>`<article class="metric"><div class="metric-label">${esc(c[0])}</div><div class="metric-value">${esc(c[1])}</div><div class="metric-hint">${esc(c[2])}</div></article>`).join('');
    $('storeRows').innerHTML=data.stores.map(r=>`<tr><td><button class="store-button" data-store="${esc(r.store_id)}">${esc(r.store_code || r.store_name)}<span class="cell-note">${esc(r.store_name)}${r.active===false?' · inactive':''}</span></button></td><td class="number">${number(r.order_count)}</td>${currencyCell(r.gross_sale)}${currencyCell(r.discount)}${currencyCell(r.tax)}${currencyCell(r.net_sales,true)}${currencyCell(r.received)}${currencyCell(r.refunded)}${currencyCell(r.net_collection)}${currencyCell(r.current_due_on_booked_orders)}</tr>`).join('') || empty(10,'No stores found.');
    $('dayRows').innerHTML=data.days.map(r=>`<tr><td>${date(r.day)}</td><td class="number">${number(r.order_count)}</td>${currencyCell(r.net_sales,true)}${currencyCell(r.received)}${currencyCell(r.refunded)}${currencyCell(r.net_collection)}</tr>`).join('');
    const modes=data.paymentModes || [];const received=Math.max(1,Number(s.received));
    $('paymentModes').innerHTML=modes.map(r=>`<div class="mode"><div class="mode-top"><span>${esc(modeName(r.mode))}<span class="cell-note">${number(r.payment_count)} payments</span></span><strong>${money(r.received)}</strong></div><div class="bar"><span style="width:${Math.max(0,Math.min(100,Number(r.received)/received*100))}%"></span></div></div>`).join('') || '<p class="muted small">No customer receipts in this period.</p>';
    $('adjustments').innerHTML=[['GST on selected bookings',s.tax],['Net sales before GST',s.net_before_tax],['Saved billing adjustment',s.billing_adjustment],['Money refunded',s.refunded],['Credit refunds (non-cash)',s.credit_refunds],['Net customer receipts',s.net_collection]].map(([label,value])=>`<div><span>${esc(label)}</span><strong>${money(value)}</strong></div>`).join('');
  }
  async function load() {
    if(!state.token)return;
    const version=++state.version;showError('');setBusy(true);
    for(const id of ['overview','orders','accounts'])$(id).hidden=true;
    try {
      if(state.tab==='accounts') {
        const rows=await api('/api/admin/finance-users');if(version!==state.version)return;
        $('accountRows').innerHTML=rows.map(r=>`<tr><td>${esc(r.first_name)}</td><td>${esc(r.email)}</td><td><span class="status ${r.active?'good':'off'}">${r.active?'Active':'Inactive'}</span></td><td><button class="link-button" data-account="${esc(r.id)}" data-active="${!r.active}">${r.active?'Deactivate':'Activate'}</button></td></tr>`).join('') || empty(4,'No Finance accounts yet. Admin can create the first account here.');
      } else if(state.tab==='orders') {
        const params=query(true);params.set('page',String(state.page));params.set('size','25');
        const data=await api(`/api/finance/orders?${params}`);if(version!==state.version)return;
        state.total=Number(data.total);state.hasMore=data.hasMore;
        $('orderCount').textContent=`${number(data.total)} orders · booking dates ${date($('fromDate').value)} – ${date($('toDate').value)}`;
        $('orderRows').innerHTML=data.orders.map(r=>`<tr><td>${dateTime(r.created_at)}</td><td>${esc(r.store_code)}<span class="cell-note">${esc(r.store_name)}</span></td><td class="strong">${esc(r.order_number)}<span class="cell-note">${esc(r.invoice_number || 'Invoice not generated')}</span></td><td>${esc(r.customer_name || '—')}<span class="cell-note">${esc(r.customer_phone)}</span></td><td><span class="status ${r.status==='DELIVERED'?'good':''}">${esc(r.status?.replaceAll('_',' '))}</span><span class="cell-note">${esc(r.payment_status?.replaceAll('_',' '))}</span></td>${currencyCell(r.gross)}${currencyCell(r.discount)}${currencyCell(r.tax)}${currencyCell(r.total,true)}${currencyCell(r.paid)}${currencyCell(r.due)}<td><button class="link-button" data-order="${esc(r.id)}">View →</button></td></tr>`).join('') || empty(12);
        $('previous').disabled=state.page===0;$('next').disabled=!data.hasMore;$('pageLabel').textContent=`Page ${state.page+1} of ${Math.max(1,Math.ceil(data.total/25))}`;
      } else {
        const data=await api(`/api/finance/report?${query()}`);if(version!==state.version)return;drawOverview(data);
      }
      $(state.tab).hidden=false;updateTime();
    } catch(error) { if(version===state.version && state.token)showError(error.message); }
    finally { if(version===state.version)setBusy(false); }
  }

  function selectTab(tab) {
    if(tab==='accounts' && state.me?.role!=='ADMIN')return;
    state.tab=tab;state.page=0;$('filters').hidden=tab==='accounts';
    for(const button of document.querySelectorAll('[data-tab]')){button.classList.toggle('active',button.dataset.tab===tab);if(button.dataset.tab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
    load();
  }
  function addDays(iso,days) { const d=new Date(`${iso}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10); }
  function preset(kind) {
    const t=state.today;let from=t,to=t;
    if(kind==='yesterday')from=to=addDays(t,-1);
    if(kind==='week')from=addDays(t,-6);
    if(kind==='month')from=`${t.slice(0,7)}-01`;
    if(kind==='lastMonth'){to=addDays(`${t.slice(0,7)}-01`,-1);from=`${to.slice(0,7)}-01`;}
    if(kind==='year')from=`${t.slice(0,4)}-01-01`;
    $('fromDate').value=from;$('toDate').value=to;state.page=0;
    for(const b of document.querySelectorAll('[data-range]'))b.classList.toggle('selected',b.dataset.range===kind);
  }
  async function download(kind,button) {
    button.disabled=true;showError('');
    try {
      const blob=await api(`/api/finance/export/${kind}.csv?${query(kind==='orders')}`,{download:true});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`whitefox-finance-${kind}-${$('fromDate').value}-${$('toDate').value}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(error){showError(error.message);}finally{button.disabled=false;}
  }
  const simpleTable=(headers,rows) => `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(cells=>`<tr>${cells.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join(''):empty(headers.length,'No records.')}</tbody></table></div>`;
  async function detail(id) {
    $('detailTitle').textContent='Order details';$('detailBody').innerHTML='<div class="detail-content muted">Loading order details…</div>';$('detailDialog').showModal();
    try {
      const r=await api(`/api/finance/orders/${encodeURIComponent(id)}`);if(!$('detailDialog').open)return;
      $('detailTitle').textContent=`${r.store_code} · Order ${r.order_number}`;
      $('detailBody').innerHTML=`<div class="detail-content"><div class="detail-meta">${[['Customer',r.customer_name],['Phone',r.customer_phone],['Booked · IST',dateTime(r.created_at)],['Delivery date',date(r.delivery_date)],['Status',r.status],['Bill total',money(r.total)],['Recorded paid',money(r.paid)],['Current customer due',money(r.due)]].map(([label,value])=>`<div><span>${esc(label)}</span>${esc(value || '—')}</div>`).join('')}</div><p class="muted small">Hangers: ${number(r.hanger_count)} · Hanger charges: ${money(r.hanger_charge)}</p><h3>Order items</h3>${simpleTable(['Garment','Variant','Service','Quantity','Unit price','Line total'],r.items.map(i=>[i.item_name,i.variant_name,i.service_type,i.quantity,money(i.unit_price),money(i.total_price)]))}<h3>Payments · all dates</h3>${simpleTable(['Payment date · IST','Mode','Status','Amount','Reference','Handled by'],r.payments.map(p=>[dateTime(p.paid_at),modeName(p.payment_mode),p.status,money(p.amount),p.transaction_reference,p.handled_by_employee_name || p.recorded_by_user_name]))}<h3>Refunds · all dates</h3>${simpleTable(['Recorded · IST','Processed · IST','Mode','Status','Amount','Reason'],r.refunds.map(p=>[dateTime(p.created_at),dateTime(p.processed_at),modeName(p.refund_mode),p.status,money(p.amount),p.reason]))}</div>`;
    } catch(error){$('detailBody').innerHTML=`<div class="detail-content"><p class="error">${esc(error.message)}</p></div>`;}
  }

  $('loginForm').addEventListener('submit',async event=>{
    event.preventDefault();$('loginButton').disabled=true;showError('','loginError');
    try {
      const auth=await api('/api/v1/auth/finance-login',{method:'POST',body:{email:$('email').value.trim(),password:$('password').value}});
      if(!auth.token || !['FINANCE','ADMIN'].includes(auth.role))throw new Error('A Finance or Admin login is required.');
      state.token=auth.token;
      const [me,stores]=await Promise.all([api('/api/finance/me'),api('/api/finance/stores')]);
      state.me=me;state.today=me.today;$('accountName').textContent=me.email;$('roleLabel').textContent=me.role;
      $('accountsTab').hidden=me.role!=='ADMIN';
      $('store').innerHTML='<option value="">All stores</option>'+stores.map(s=>`<option value="${esc(s.id)}">${esc(s.store_code)} · ${esc(s.name)}${s.active===false?' (inactive)':''}</option>`).join('');
      $('password').value='';$('search').value='';preset('today');$('login').hidden=true;$('app').hidden=false;selectTab('overview');
    } catch(error){signOut(error.message);}finally{$('loginButton').disabled=false;}
  });
  $('logout').addEventListener('click',()=>signOut());$('refresh').addEventListener('click',()=>load());
  $('filterForm').addEventListener('submit',event=>{event.preventDefault();state.page=0;load();});
  for(const id of ['fromDate','toDate'])$(id).addEventListener('change',()=>document.querySelectorAll('[data-range]').forEach(b=>b.classList.remove('selected')));
  $('searchForm').addEventListener('submit',event=>{event.preventDefault();state.page=0;load();});
  $('previous').addEventListener('click',()=>{if(state.page>0){state.page--;load();}});
  $('next').addEventListener('click',()=>{if(state.hasMore){state.page++;load();}});
  $('exportDaily').addEventListener('click',event=>download('daily',event.currentTarget));
  $('exportOrders').addEventListener('click',event=>download('orders',event.currentTarget));
  $('addAccount').addEventListener('click',()=>{$('accountForm').reset();showError('','accountError');$('accountDialog').showModal();});
  $('accountForm').addEventListener('submit',async event=>{
    event.preventDefault();$('createAccount').disabled=true;showError('','accountError');
    try{await api('/api/admin/finance-users',{method:'POST',body:{name:$('newName').value.trim(),email:$('newEmail').value.trim(),password:$('newPassword').value}});$('newPassword').value='';$('accountDialog').close();load();}
    catch(error){showError(error.message,'accountError');}finally{$('createAccount').disabled=false;}
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.close)$(button.dataset.close).close();
    if(button.dataset.tab)selectTab(button.dataset.tab);
    if(button.dataset.range){preset(button.dataset.range);load();}
    if(button.dataset.store){$('store').value=button.dataset.store;selectTab('orders');}
    if(button.dataset.order)detail(button.dataset.order);
    if(button.dataset.account){button.disabled=true;try{await api(`/api/admin/finance-users/${encodeURIComponent(button.dataset.account)}`,{method:'PATCH',body:{active:button.dataset.active==='true'}});load();}catch(error){showError(error.message);}finally{button.disabled=false;}}
  });
  setInterval(()=>{if(state.token && !state.busy && !document.hidden && !document.querySelector('dialog[open]') && !['INPUT','SELECT'].includes(document.activeElement?.tagName))load();},60000);
})();
