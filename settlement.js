
const pages=['商品資料庫','月結明細','運費與倉儲紀錄','廠商成本','參數設定'],icons=['▦','▤','▱','▧','⚙'],descs=['管理商品規格、供應價與發貨資訊。','核對每筆訂單商品的收入、成本與結算利潤。','核對物流帳單、費用負擔與商品分攤。','依廠商核對結算條件、商品成本與最終應付。','調整本次預覽的月結匯率與平台手續費率。'];
const data=[];
const platforms=['日本樂天','Shopify','NETSEA'], el=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), n=v=>Number(v).toLocaleString('zh-TW',{maximumFractionDigits:2}), nt=v=>'NT$'+n(v), pct=v=>n(v*100)+'%', key='viewec-settlement-preview-v3';
let page=1,platform=platforms[0],month='2026-10',query='',vendor='',selected='',pendingOnly=false;
const product=sku=>data.find(x=>x[0]===sku);
let db;
function installState(value){db=structuredClone(value);data.splice(0,data.length,...db.catalog);platforms.splice(0,platforms.length,...db.platforms);if(!platforms.includes(platform))platform=platforms[0]}
function project(v){return db.vendors.find(x=>x.name===v)?.project||'未分類'}
async function save(){await window.commitSettlement(structuredClone(db))}

const section=(title,html)=>'<section class="card pad section"><h2>'+title+'</h2>'+html+'</section>', line=(k,v)=>'<div class="line"><span>'+k+'</span><b>'+v+'</b></div>',table=(hs,rs)=>'<div class="scroll"><table><thead><tr>'+hs.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rs.map(c=>'<tr>'+c.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>',opts=(vs,val)=>vs.map(v=>'<option '+(v===val?'selected':'')+'>'+esc(v)+'</option>').join('');
const shipModes=['廠商自付','我方負擔','我方代付、向廠商扣回'];
function isJP(p){return /^(JP|日本)$/i.test(String(p?.[7]||'').normalize('NFKC').trim())}
function skuMode(p){return p?.[8]||(isJP(p)?shipModes[0]:shipModes[1])}
const followSKU='跟隨商品主檔';
function followsShipCatalog(r){
 return r.shipSource==='catalog'||(!r.shipSource&&isJP(product(r.sku)));
}
function modeInput(r){return followsShipCatalog(r)?followSKU:rowMode(r)}
function linkLegacy(state,products){
 const skus=new Set(products.map(p=>p[0]));
 for(const r of state.entries)if(skus.has(r.sku)&&!r.shipSource)r.shipSource='catalog';
}
function rowMode(r){if(followsShipCatalog(r))return skuMode(product(r.sku));return r.shipMode||(r.vendorShip?shipModes[2]:shipModes[1])}
function setMode(r,value){
 r.shipSource=!value||value===followSKU?'catalog':'manual';if(value===followSKU)value='';
 const mode=({'我方':shipModes[1],'廠商':shipModes[2]})[value]||value||skuMode(product(r.sku));
 if(!shipModes.includes(mode))throw Error('運費負擔方式無效。');
 r.shipMode=mode;r.vendorShip=mode===shipModes[2];
}
function bulkShipMode(){
 const products=[...document.querySelectorAll('.jpPick:checked')].map(x=>data[+x.value]);
 if(!products.length)return alert('請勾選商品。');
 modal('批量修改運費負擔方','<p>已勾選 '+products.length+' 個 SKU，同步既有未標記來源及跟隨主檔的明細；已指定的例外保留。</p><label>運費方式<select name="mode">'+opts(['依發貨地預設',...shipModes],'')+'</select></label>',v=>{linkLegacy(db,products);products.forEach(p=>p[8]=v.mode==='依發貨地預設'?'':v.mode);pickedSkus.clear();db.catalog=data.slice();syncBills(db,new Set(db.entries.filter(r=>products.some(p=>p[0]===r.sku)).map(freightKey)))});
}
function effective(history,m){
 const start=Object.keys(history||{}).filter(k=>k<=m).sort().pop();
 return start?history[start]:undefined;
}
function platformPrice(item,p){
 if(!item)return '';
 const key=JSON.stringify([item[0],p]);
 const history=db.priceTerms?.[key]||{};
 const latest=Object.keys(history).sort().pop();
 const configured=db.productPrices?.[key]??history[latest];
 return configured??(p==='日本樂天'?(item[5]??''):'');
}
function vendorAt(v,p,m){return {...v,...effective(v.contracts?.[p],m)}}
function partners(){
 const sellers=new Map(data.map(x=>[x[0],x[2]]));
 const traded=new Set(db.entries.filter(r=>r.platform===platform).map(r=>sellers.get(r.sku)));
 return db.vendors.map((v,i)=>({v,i})).filter(({v})=>v.members?.[platform]??traded.has(v.name));
}
function managePartners(){
 const included=new Set(partners().map(x=>x.i));
 modal('合作廠商 · '+esc(platform),'<p>勾選此平台的合作廠商。既有訂單保留原平台。</p>'+db.vendors.map((v,i)=>'<label>'+esc(v.name)+'<input type="checkbox" name="v'+i+'" '+(included.has(i)?'checked':'')+'></label>').join(''),values=>{
 db.vendors.forEach((v,i)=>{v.members={...v.members,[platform]:!!values['v'+i]}})
 });
}
function contractForm(i){
 const v=db.vendors[i],term=vendorAt(v,platform,month);
 modal('平台結算條件 · '+esc(v.name),'<p>'+esc(platform)+'</p><label>生效月份<input name="start" type="month" required value="'+month+'"></label><label>結算方式<select name="mode">'+opts(['固定供應價','代銷抽成'],term.mode)+'</select></label><label>廠商抽成率（%）<input name="rate" required type="number" min="0" max="100" step="any" value="'+term.rate+'"></label>',x=>{
 v.contracts={...v.contracts,[platform]:{...v.contracts?.[platform],[x.start]:{mode:x.mode,rate:Number(x.rate)}}};
 });
}
function priceForm(i){
 const item=data[i];
 modal('平台售價 · '+esc(item[0]),'<label>平台<select name="p">'+opts(platforms,platform)+'</select></label><label>日幣單價<input type="number" name="price" required min="0" step="any"></label>',x=>{
 setPrices(db,item[0],[[x.p,Number(x.price)]]);
 });
 const form=el('edit');function load(){form.elements.price.value=platformPrice(item,form.elements.p.value)}
 form.elements.p.onchange=load;load();
}
function fixedRule(p){return isJP(p)?p?.[10]:null}
function fixedSettings(unit,currency,amount,origin){
 if(!unit||unit==='依運單')return null;
 if(!isJP([,,,,,,,origin])||!['每件','每單'].includes(unit)||!['JPY','TWD'].includes(currency)||String(amount??'').trim()===''||!Number.isFinite(+amount)||+amount<0)throw Error('請確認 JP 發貨地、固定運費、幣別及計費方式。');
 return {unit,currency,amount:+amount};
}
function splitMoney(amount,entries){
 const cents=Math.round(amount*100),qty=sum(entries,'q');
 const parts=entries.map(r=>{const exact=cents*r.q/qty;return {id:r.id,value:Math.floor(exact),rest:exact%1}});
 const extra=cents-parts.reduce((a,b)=>a+b.value,0);
 parts.sort((a,b)=>b.rest-a.rest||a.id.localeCompare(b.id));
 return new Map(parts.map((p,i)=>[p.id,(p.value+(i<extra?1:0))/100]));
}
function shipAmounts(){
 const groups=new Map(),result=new Map();
 for(const r of db.entries.filter(r=>r.platform===platform)){
  const key=freightKey(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 for(const [key,items] of groups){
  const bill=db.customerFreight?.[key],rate=m=>db.params[m]?.platformFx?.[platform]??db.params[m]?.fx;
  const income=bill?bill.amount*rate(bill.month):0, shares=splitMoney(income||0,items);
  const fixed=items.filter(r=>fixedRule(product(r.sku))?.unit==='每單'&&!r.shipOverride);
  const terms=new Set(fixed.map(r=>{const f=fixedRule(product(r.sku));return JSON.stringify([f.currency,f.amount,f.currency==='JPY'?rate(r.month):1])}));
  const f=fixed.length&&fixedRule(product(fixed[0].sku));
  const costs=terms.size===1?splitMoney(f.amount*(f.currency==='JPY'?rate(fixed[0].month):1),fixed):new Map();
  for(const r of items){
   const rule=!r.shipOverride&&fixedRule(product(r.sku));
   const charge=rule?(rule.unit==='每單'?(costs.get(r.id)??null):Math.round(rule.amount*r.q*(rule.currency==='JPY'?rate(r.month):1)*100)/100):r.ship;
   result.set(r.id,{ship:charge,income:shares.get(r.id),incomeTotal:income||0,incomePending:!!bill&&!Number.isFinite(income),shipLabel:r.shipOverride?'明細指定':rule?(rule.unit==='每單'&&terms.size>1?'待核對：同單固定運費設定不一致':'JP 固定運費／'+rule.unit):'依運單'});
  }
 }
 return result;
}
function incomeForm(order=''){
 const prev=db.customerFreight?.[JSON.stringify([platform,order])],pref=db.freightPrefs?.[platform]||{};
 modal('登錄客付運費收入',inputRow('訂單編號','order',order,'text',!!order)+inputRow('結算月份','month',prev?.month||month,'month')+inputRow('整單實收運費（JPY）','amount',prev?.amount??pref.amount??0,'number'),v=>{
 const key=v.order.trim();if(!key)throw Error('請填訂單編號');
 db.customerFreight??={};db.customerFreight[JSON.stringify([platform,key])]={platform,order:key,month:v.month,amount:+v.amount};
 });
}
function freightPref(){
 const old=db.freightPrefs?.[platform]||{};
 modal(esc(platform)+'｜客付運費設定',inputRow('新建訂單運費預填（JPY）','amount',old.amount??0,'number')+'<label><input type="checkbox" name="fee" '+(old.fee?'checked':'')+'>客付運費列入平台手續費基礎</label>',v=>{db.freightPrefs??={};db.freightPrefs[platform]={amount:+v.amount,fee:!!v.fee}});
}
function incomeRecords(){return Object.values(db.customerFreight||{}).filter(b=>b.platform===platform&&inPeriod(b.month))}
function incomePage(){const records=incomeRecords();return section('客付運費收入 · '+esc(platform),'<div class="filters"><button class="primary" onclick="incomeForm()">新增訂單運費</button><button onclick="freightPref()">平台收費設定</button></div>'+table(['結算月份','訂單編號','整單實收運費（JPY）','操作'],records.map((b,i)=>[esc(b.month),esc(b.order),n(b.amount),'<button onclick="incomeForm(incomeRecords()['+i+'].order)">修改</button>'])))}
function rows(){const amounts=shipAmounts(),shares=warehouseShares();return db.entries.filter(r=>r.platform===platform&&inPeriod(r.month)).map(r=>{if(shares.has(r.id))r={...r,...shares.get(r.id)};r={...r,...amounts.get(r.id)};let param=db.params[r.month],fx=param.platformFx?.[platform]??param.fx;let item=product(r.sku);if(!item&&isTikTok(r.platform)&&r.tikId)return {...r,name:'待補商品對應',v:'',rev:0,cost:0,fee:0,vendorFee:0,pc:0,pending:true,profit:0,fx,settlementMode:'待補商品對應',payer:'—'};r={...r,vendorShip:rowMode(r)===shipModes[2]};if(r.priceSource==="catalog")r={...r,u:platformPrice(item,platform,r.month)===''?(item[5]??r.u):platformPrice(item,platform,r.month)};let [,name,v,c]=item,vs=vendorAt(db.vendors.find(x=>x.name===v),platform,r.month),base=r.u*r.q*r.vr/100*fx,sales=Math.max(0,base-r.disc*fx),rev=sales+r.income,cost=c*(r.vr/100)*r.q*(vs.mode==='代銷抽成'?1-vs.rate/100:1),fee=(sales+(db.freightPrefs?.[platform]?.fee?r.income:0))*param.rates[platforms.indexOf(platform)]/100,payer=feePayer(vs,r.month),vendorFee=payer==='廠商'?fee:0,pc=r.points*fx,direct=rowMode(r)===shipModes[0],pending=r.incomePending||(isTikTok(r.platform)&&r.tikId&&r.priceSource==='catalog'&&platformPrice(item,platform,r.month)==='')||(!direct&&r.ship===null)||r.storage===null,profit=rev-cost-(fee-vendorFee)-pc-(direct||r.vendorShip?0:r.ship)-r.storage;return {...r,name,v,rev,cost,fee,payer,vendorFee,pc,pending,profit,fx,settlementMode:vs.mode,commission:vs.rate}})}
let batchText='';
function batchOrders(text){return new Set(text.trim().split(/[\s,，、;；]+/u).filter(Boolean))}
let orderView='all';
const viewNames={all:'全部明細',loss:'負利潤訂單',pending:'待處理異常訂單'};
function orderKey(r){return JSON.stringify([r.month,r.order])}
function orderStates(rs){
 const states=new Map();
 for(const r of rs){
  const key=orderKey(r),state=states.get(key)||{profit:0,pending:false};
  state.profit+=r.profit;state.pending||=r.pending;states.set(key,state);
 }
 return states;
}
function visible(){
 const rs=rows(),states=orderStates(rs),orders=batchOrders(batchText);
 const matches=new Set(rs.filter(r=>(!orders.size||orders.has(r.order))&&(!vendor||r.v===vendor)&&[r.sku,r.name,r.order,r.campaign,r.note].join(' ').toLowerCase().includes(query.toLowerCase())).map(orderKey));
 return rs.filter(r=>{
  const state=states.get(orderKey(r));
  return (orderView==='all'?(!orders.size||orders.has(r.order))&&(!vendor||r.v===vendor)&&[r.sku,r.name,r.order,r.campaign,r.note].join(' ').toLowerCase().includes(query.toLowerCase()):matches.has(orderKey(r))&&(orderView==='pending'?state.pending:!state.pending&&state.profit<0));
 });
}
function refreshOrders(){
 const targets=db.entries.filter(r=>r.platform===platform&&inPeriod(r.month));
 if(!targets.length)return alert('所選期間沒有月結明細。');
 modal('套用最新資料','<p>'+esc(platform)+' · '+esc(periodLabel())+'，共 '+targets.length+' 筆明細（含目前篩選隱藏的明細）。</p><p>重新依商品、廠商、運費與倉儲紀錄計算。指定成交價與手動調整的運費金額會保留。</p><label><input type="checkbox" name="resetMode">將本期已指定的運費負擔方式也改為跟隨 SKU</label>',options=>{
  for(const r of targets)if(options.resetMode||!r.shipSource)setMode(r,followSKU);
  syncBills(db,new Set(targets.map(freightKey)));
  window.lastRefresh='已套用 '+targets.length+' 筆 · '+platform+' · '+periodLabel();
 });
}

const sum=(rs,k)=>rs.reduce((a,r)=>a+r[k],0), stat=r=>r.pending?'<span class="pill warn">成本待帳</span>':'<span class="pill">已核對</span>';
function go(i){page=i;render()}function scope(p,m){orderView='all';batchText='';platform=p;month=m;selected='';vendor='';query='';pendingOnly=false;render()}
function render(){el('nav').innerHTML=pages.map((t,i)=>'<button class="nav '+(i===page?'on':'')+'" onclick="go('+i+')"><span class="icon">'+icons[i]+'</span>'+t+'</button>').join('');el('crumb').textContent=pages[page];el('title').textContent=page===1?'月結工作台':pages[page];el('desc').textContent=descs[page];el('actions').innerHTML=page===1?'<button onclick="el(\'file\').click()">↑ 匯入 CSV</button> <button onclick="refreshOrders()">套用最新資料</button> <button onclick="exportCSV()">↓ 匯出目前結果</button> <button class="primary" onclick="startManualEntry()">＋ 手動建檔</button>':page===3?'<button class="primary" onclick="vendorForm()">＋ 新增廠商</button>':'';
 const out=el('content');out.innerHTML=(page!==0&&page!==4&&!(page===2&&logisticsTab==='warehouse')?'<section class="card pad section"><div class="filters"><b>平台</b>'+platforms.map((p,i)=>'<button class="'+(platform===p?'primary':'')+'" onclick="scope(platforms['+i+'],month)">'+p+'</button>').join('')+periodUI()+'</div></section>':'');
 if([0,2,3].includes(page))el('actions').insertAdjacentHTML('beforeend',transferTools());if(page===1){out.insertAdjacentHTML('beforeend','<div id="metrics" class="cards"></div><div class="grid"><section class="card pad"><div class="filters"><select aria-label="廠商" onchange="vendor=this.value;renderMonthlyDetails()"><option value="">全部廠商</option>'+opts(db.vendors.map(x=>x.name),vendor)+'</select><input placeholder="搜尋訂單、SKU、活動或備註" value="'+esc(query)+'" oninput="query=this.value;renderMonthlyDetails()"></div><details '+(batchText?'open':'')+'><summary style="cursor:pointer;padding:10px 0;color:#1852a8">批量訂單編號</summary><label>貼上訂單編號（每行一筆，或以逗號分隔）<textarea style="display:block;width:100%;font:inherit" rows="3" placeholder="JP-1101&#10;JP-1102" oninput="batchText=this.value;renderMonthlyDetails()">'+esc(batchText)+'</textarea></label></details><div class="tabs">'+Object.entries(viewNames).map(([key,label])=>'<button id="view-'+key+'" data-key="'+key+'" onclick="orderView=this.dataset.key;renderMonthlyDetails()">'+label+'</button>').join('')+'</div><div id="list"></div></section><section class="card pad detail" id="detail"></section></div>');renderMonthlyDetails()}
 if(page===0){el('actions').insertAdjacentHTML('afterbegin','<button class="primary" onclick="productForm()">＋ 新增商品</button> ');out.innerHTML=productPage()}
 if(page===2){out.insertAdjacentHTML('afterbegin',logisticsTabs());if(logisticsTab==='income'){out.insertAdjacentHTML('beforeend',incomePage());return}if(logisticsTab==='warehouse'){out.insertAdjacentHTML('beforeend',warehousePage());return}out.insertAdjacentHTML('beforeend',section('匯入運費明細','<p>可先匯入運費，待月結明細建立後自動分攤。同一份 CSV 可含多個月份。系統依目前平台與訂單編號跨月配對。必填欄位為訂單編號、出貨單號、運費；選填「帳單月份」（可填年月或完整日期）。運費以台幣計，依商品淨重 × 出貨件數分攤。</p><input type="file" accept=".csv" aria-label="匯入運費 CSV" onchange="freight(this.files[0]);this.value=String()"><p class="foot" id="freightResult" role="status"></p>'));out.insertAdjacentHTML('beforeend',pendingBills()+logPage('ship'));filterFreight()}
 if(page===3){out.insertAdjacentHTML('beforeend',section(esc(platform)+'｜廠商主檔','<button onclick="managePartners()">設定合作廠商</button> <button id="feeBulk" disabled onclick="openFeeBulk()">批量修改平台手續費負擔方（0）</button><small>　負擔方顯示月份：'+esc(month)+'</small>'+rail(table(['<input type="checkbox" id="feeAll" aria-label="全選廠商" onchange="feeBoxes().forEach(b=>b.checked=this.checked);updateFeeChecks()">','專案類型','廠商名稱','結算方式','抽成率','平台手續費負擔方','備註','操作'],partners().map(({v:master,i})=>{const v=vendorAt(master,platform,month);return ['<input type="checkbox" data-vendor-fee aria-label="勾選 '+esc(v.name)+'" value="'+i+'" onchange="updateFeeChecks()">',esc(v.project)||'未分類',esc(v.name),v.mode,v.mode==='代銷抽成'?v.rate+'%':'—',feePayer(v,month)+'負擔',esc(v.note),'<button onclick="contractForm('+i+')">平台條件</button>'+ops('vendorForm('+i+')',"removeMaster('vendor',"+i+")")]})),false))+section('每月廠商對帳 · '+platform,table(costHeaders,costRows().map(a=>a.map(esc)))))}
 if(page===4){out.innerHTML=section('平台與專案管理','<div class="filters"><button onclick="newSetting(true)">＋ 新增平台</button><button onclick="newSetting(false)">＋ 新增專案類型</button></div><p class="foot">專案類型：'+db.projects.map(esc).join('、')+'</p>')+section('登錄月結參數','<form id="param"><label>結算月份 <input required id="pm" type="month" value="'+month+'" onchange="paramLoad()"></label><label>月結匯率（TWD／JPY）<input id="fx" type="number" required min=".000001" step="any"></label>'+platforms.map((p,i)=>'<label>'+p+' 手續費率（%）<input id="rate'+i+'" type="number" min="0" max="100" required step="any"></label><label>'+esc(p)+' 專用匯率（留白沿用共用）<input id="pfx'+i+'" type="number" min=".000001" step="any"></label>').join('')+'<button class="primary">儲存本月參數</button></form>')+section('歷月設定',table(['結算月份','匯率 TWD／JPY',...platforms.map(x=>x+'（%）')],Object.keys(db.params).sort().reverse().map(m=>[m,db.params[m].fx,...db.params[m].rates])))+section('費用分攤與關帳',line('運費分攤','依同張出貨單商品重量')+line('倉儲分攤','分項月帳單按訂單與件數計算，入庫每件 NT$4')+line('關帳狀態','未鎖定'));paramLoad();el('param').onsubmit=async e=>{e.preventDefault();month=el('pm').value;db.params[month]={platformFx:Object.fromEntries(platforms.flatMap((p,i)=>el('pfx'+i).value?[[p,+el('pfx'+i).value]]:[])),fx:+el('fx').value,rates:platforms.map((_,i)=>+el('rate'+i).value)};await save();render()}}
}
function paramLoad(){let p=db.params[el('pm').value];el('fx').value=p?.fx??'';platforms.forEach((name,i)=>{el('rate'+i).value=p?.rates[i]??0;el('pfx'+i).value=p?.platformFx?.[name]??''})}
async function deleteMonthlyIds(ids){
 const entries=db.entries.filter(r=>!ids.has(r.id));
 const next={...db,entries};syncBills(next,new Set(db.entries.filter(r=>ids.has(r.id)).map(freightKey)));
 await window.commitSettlement(structuredClone(next));db=next;
}
function deletionPlan(text){
 const [header,...lines]=parseCSV(text);
 const names=(header||[]).map(name=>name.trim()),i=names.indexOf('明細ID');
 if(i<0||names.lastIndexOf('明細ID')!==i)throw Error('CSV 必須包含一欄「明細ID」。');
 if(!lines.length)throw Error('請至少提供一筆明細 ID。');
 const records=new Map(db.entries.map(r=>[r.id,r])),seen=new Set(),matched=[],report=importReport(header,lines);
 lines.forEach((line,n)=>{
  const id=(line[i]||'').trim(),r=records.get(id);
  const reason=line.length!==header.length?'欄數與表頭不同':!id?'明細ID 空白':seen.has(id)?'檔案中重複的 ID':!r?'查無明細ID':r.platform!==platform||!inPeriod(r.month)?'超出目前平台或期間':'';
  if(reason){report.reject(n,reason);return}
  seen.add(id);matched.push(r);
 });
 return {matched,report};
}
function reviewDeletion(text,filename){
 const {matched,report}=deletionPlan(text),d=el('dialog');
 d.innerHTML='<h2>核對 CSV 刪除清單</h2><p>'+esc(platform)+' · '+esc(periodLabel())+'　符合 '+matched.length+' 筆，略過 '+report.skipped.length+' 筆</p>'+
 table(['明細ID','月份','訂單編號','SKU','件數'],matched.map(r=>[r.id,r.month,r.order,r.sku,r.q].map(esc)))+
 (report.skipped.length?table(['資料列','略過原因'],report.skipped.map(r=>[r[0],esc(r[3])]))+'<button id="csvDeleteErrors">下載略過項目 CSV</button>':'')+
 '<button id="cancelDeletion">取消</button> <button class="danger" id="applyDeletion">確認刪除 '+matched.length+' 筆</button>';
 el('cancelDeletion').onclick=()=>d.close();
 if(report.skipped.length)el('csvDeleteErrors').onclick=()=>downloadErrors(report,filename);
 const apply=el('applyDeletion');apply.disabled=!matched.length;
 apply.onclick=async()=>{apply.disabled=true;try{await deleteMonthlyIds(new Set(matched.map(r=>r.id)));d.close();render();alert('已刪除 '+matched.length+' 筆月結明細。')}catch(error){apply.disabled=false;alert(error.message)}};
 d.showModal();
}
function renderMonthlyDetails(){let a=visible(),ok=a.filter(r=>!r.pending),rev=sum(ok,'rev'),r=a.find(x=>x.id===selected)||a[0];for(const k of Object.keys(viewNames))el('view-'+k).className=orderView===k?'active':'';el('metrics').innerHTML=[['總收入（含客付運費）',nt(sum(a,'rev'))],['已核對商品利潤',nt(sum(ok,'profit'))],['已核對利潤率',rev?pct(sum(ok,'profit')/rev):'—'],['待處理異常',a.length-ok.length+' 筆']].map(([k,v],i)=>'<div class="card metric '+(i===3?'amber':'')+'">'+k+'<b>'+v+'</b></div>').join('');
el('list').innerHTML='<p>'+esc(window.lastRefresh||'')+'</p><b>'+new Set(a.map(orderKey)).size+' 張訂單 · '+a.length+' 列商品</b><div class="filters"><button id="csvDeleteButton">依 CSV 刪除</button><input hidden id="csvDeleteFile" type="file" accept=".csv,text/csv"><button id="markCopies" type="button">勾選完全相同的重複列</button><button id="deleteChecked" class="danger" disabled>刪除已勾選（0）</button></div>'+table(['<input aria-label="全選目前篩選結果" type="checkbox" id="checkAll">','月份' ,'訂單編號','商品／SKU','專案類型','日幣單價','件數','利潤 TWD','利潤率','狀態','折扣活動名稱','備註','操作'],a.map((x,i)=>['<input aria-label="勾選 '+esc(x.order)+' '+esc(x.sku)+'" type="checkbox" data-check>',x.month,'<button class="link" type="button" data-month-select>'+esc(x.order)+'</button>',esc(x.name)+'<br><small>'+esc(x.sku)+'</small>',esc(project(x.v)),'¥'+n(x.u),x.q,x.pending?'待帳':n(x.profit),x.pending||!x.rev?'—':pct(x.profit/x.rev),stat(x),esc(x.campaign)||'—',esc(x.note)||'—','<button type="button" data-month-edit>修改</button>']))+'<p class="foot">'+platform+' · '+periodLabel()+' · '+a.length+' 筆商品明細</p>';
const displayedRows=el('list').querySelectorAll('tbody tr');
 el('csvDeleteButton').onclick=()=>el('csvDeleteFile').click();
 el('csvDeleteFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  const scopeKey=JSON.stringify([platform,bounds()]);
  try{const text=await file.text();if(page===1&&scopeKey===JSON.stringify([platform,bounds()]))reviewDeletion(text,file.name)}
  catch(error){alert(error.message)}
 };
 const checks=[...el('list').querySelectorAll('[data-check]')], all=el('checkAll'), del=el('deleteChecked');
 function syncChecks(){
  const count=checks.filter(c=>c.checked).length;
  all.checked=count>0&&count===checks.length;all.indeterminate=count>0&&!all.checked;
  all.disabled=!checks.length;del.disabled=!count;del.textContent='刪除已勾選（'+count+'）';
 }
 el('markCopies').onclick=()=>{
  const originals=new Map(db.entries.map(r=>[r.id,r])), seen=new Set();
  checks.forEach((box,i)=>{
   const row=originals.get(a[i].id);
   const signature=JSON.stringify([row.platform,row.month,row.priceSource,rowMode(row),...fields.map(([key])=>row[key]??null)]);
   box.checked=seen.has(signature);seen.add(signature);
  });
  syncChecks();
  if(!checks.some(c=>c.checked))alert('目前篩選結果中沒有完全相同的重複列。');
 };
 all.onchange=()=>{checks.forEach(c=>c.checked=all.checked);syncChecks()};
 checks.forEach(c=>c.onchange=syncChecks);
 del.onclick=async()=>{
  const ids=new Set(a.filter((r,i)=>checks[i].checked).map(r=>r.id));
  if(!ids.size||!confirm('確定刪除勾選的 '+ids.size+' 筆月結商品明細？'))return;
  try{await deleteMonthlyIds(ids);render()}catch(error){alert(error.message)}
 };
 syncChecks();
 function selectMonthlyRow(record){
  selected=record?.id||'';
  displayedRows.forEach((node,i)=>node.classList.toggle('sel',a[i]===record));
  renderSelectedMonthlyDetail(record);
 }
 displayedRows.forEach((node,i)=>{
  const record=a[i];
  node.querySelector('[data-month-select]').onclick=()=>selectMonthlyRow(record);
  node.querySelector('[data-month-edit]').onclick=()=>entry(record);
 });
 selectMonthlyRow(r);
}
function orderProfitLine(record){
 const items=rows().filter(item=>item.order===record.order&&item.month===record.month);
 const waiting=items.filter(item=>item.pending).length;
 return '<div class="total">'+line('整筆訂單利潤（'+items.length+' 列商品）',waiting?'待帳 '+waiting+' 列':nt(sum(items,'profit')))+'</div>';
}
function renderSelectedMonthlyDetail(r){
 const panel=el('detail');
 if(!r){panel.innerHTML='<h2>明細核對</h2>沒有符合條件的明細。';return}
 const group=(title,body,style='')=>'<section class="auditBox '+style+'"><h3>'+title+'</h3><div class="auditBody">'+body+'</div></section>';
 const sub=body=>'<div class="auditSub">'+body+'</div>';
 const amount=v=>v==null?'待帳':nt(v);
 const direct=rowMode(r)===shipModes[0],freight=direct||r.vendorShip?0:r.ship;
 const payable=r.vendorShip&&r.ship==null?null:r.cost-r.vendorFee-(r.vendorShip?r.ship:0);
 const fold=(label,body)=>'<details><summary>'+label+'</summary>'+sub(body)+'</details>';
 const info='<b class="link">'+esc(r.order)+'</b><h4>'+esc(r.name)+'</h4><small>'+esc(r.sku)+' · '+esc(r.v)+'</small>'+
 line('日幣單價 × 件數','¥'+n(r.u)+' × '+r.q)+fold('出貨與結算資料',line('平台／結算月份',esc(r.platform)+' · '+esc(r.month))+tikBills(r)+line('適用月結匯率',r.fx)+line('廠商結算方式',esc(r.settlementMode)+(r.settlementMode==='代銷抽成'?' '+n(r.commission)+'%':''))+line('廠商折數／我方折扣',r.vr+'%／¥'+n(r.disc)));
 const income=line('折後商品銷售額',nt(r.rev-(r.income||0)))+line('本列客付運費收入',r.incomePending?'待匯率':nt(r.income||0))+(r.incomeTotal?fold('整單客付運費收入',line('整單合計',nt(r.incomeTotal))):'')+line('本列總收入',r.incomePending?'待匯率':nt(r.rev));
 const chargeLabel=r.payer==='廠商'?'商品貨款（已扣回平台費）':'商品貨款';
 const costs=line('平台手續費（'+esc(r.payer)+'負擔）',nt(r.fee))+line(chargeLabel,nt(r.cost-r.vendorFee))+line('點數成本',nt(r.pc))+line('我方運費',amount(freight))+line(isJP(product(r.sku))?'分攤倉儲費（日本出貨免計）':'本列分攤倉儲費',amount(r.storage))+line('本列支出合計',r.pending?'待帳':nt(r.rev-r.profit))+
 fold('查看貨款與運費依據',line('扣平台費後銷售額',nt(r.rev-r.fee))+line('商品成本',nt(r.cost))+line('廠商負擔平台費',nt(r.vendorFee))+line('運費負擔方',esc(rowMode(r)))+line('負擔方式來源',followsShipCatalog(r)?'跟隨商品主檔':'明細指定')+line('運費成本來源',esc(r.shipLabel))+line('本列運費扣回',amount(r.vendorShip?r.ship:0))+line('應付商品貨款（含運費扣回）',amount(payable)))+
 (r.whParts?fold('查看倉儲費四項分攤',['訂單處理費','複合件處理費','銷售認列入庫費','分攤棧板費'].map((label,i)=>line(label,nt(r.whParts[i]))).join('')):'');
 const result='<div class="auditHero">'+line('此商品列利潤',r.pending?'待帳':nt(r.profit))+'</div>'+line('利潤率',r.pending||!r.rev?'—':pct(r.profit/r.rev))+line('單件利潤',r.pending?'—':nt(r.profit/r.q))+orderProfitLine(r)+(r.whParts?fold('查看作業費後利潤',line('扣訂單處理及出貨作業費後利潤',r.pending?'待帳':nt(r.profit+r.whParts[2]+r.whParts[3]))):'');
 panel.innerHTML='<h2>明細核對</h2>'+group('資訊',info)+group('＋ 收入',income,'auditIncome')+group('− 支出',costs,'auditExpense')+group('折扣活動與備註',line('折扣活動',esc(r.campaign)||'—')+line('備註',esc(r.note)||'—'))+group('結算',result,'auditResult')+'<button class="primary" data-detail-edit>編輯明細</button>';
 panel.querySelector('[data-detail-edit]').onclick=()=>entry(r);
}

const fields=[['order','訂單編號'],['sku','SKU管理編號'],['u','日幣單價'],['q','數量'],['vr','廠商折數(倍率)'],['disc','我方折扣(JPY)'],['campaign','折扣活動名稱'],['note','備註'],['points','點數成本(JPY)'],['shipment','出貨單號'],['ship','分攤運費(TWD)'],['storage','分攤倉儲費(TWD)'],['vendorShip','運費負擔方']];
const nums=['u','q','vr','disc','points','ship','storage'];
const isTikTok=(p=platform)=>p.toLowerCase()==='tiktok';
function checkTikId(catalog,sku,id){
 if(id&&catalog.some(p=>p[9]===id&&p[0]!==sku))throw Error('SKU ID 已對應其他商品。');
 return id;
}
function matchTikRow(r){
 if(!isTikTok()||!r.tikId)return;
 r.tikId=r.tikId.trim();
 const item=data.find(p=>p[9]===r.tikId);
 if(r.sku&&item?.[0]!==r.sku)throw Error('SKU ID 與 SKU 管理編號不符。');
 r.sku=item?.[0]||'';
}
function rematch(state){
 for(const r of state.entries){
  if(!isTikTok(r.platform)||!r.tikId||r.sku)continue;
  const item=data.find(p=>p[9]===r.tikId);
  if(item)r.sku=item[0];
 }
}
function typeTik(input,m){
 const form=input.form.elements,item=data.find(p=>p[9]&&p[9]===input.value.trim());
 form.sku.value=item?.[0]||'';
 if(form.priceSource.value==='catalog')form.u.value=platformPrice(item,platform,m);
}
function tikBills(r){
 if(!isTikTok(r.platform))return line('本列出貨單號',esc(r.shipment)||'待帳')+line('本列分攤運費',r.ship==null?'待帳':nt(r.ship));
 const bills=(db.freightCharges||[]).filter(b=>freightKey(r)===freightKey(b));
 return line('本列出貨單號',esc(r.shipment)||'待帳')+line('TikTok SKU ID',esc(r.tikId||product(r.sku)?.[9])||'—')+
 bills.map(b=>line('運單 '+esc(b.shipment),nt(b.cents/100))).join('')+
 line('訂單運費合計',bills.length?nt(bills.reduce((a,b)=>a+b.cents,0)/100):'待帳')+
 line('本列分攤運費',r.ship==null?'待帳':nt(r.ship));
}
function validate(r,m=month){if(String(r.disc??'').trim()==='')r.disc=0;if(String(r.points??'').trim()==='')r.points=0;if(!r.order.trim()||(!product(r.sku)&&!(isTikTok()&&r.tikId&&!r.sku)))throw Error('請填訂單編號並使用商品資料庫中已有的 SKU。');if(r.u==='')r.u=platformPrice(product(r.sku),platform,m);if(r.u===''&&isTikTok()&&r.tikId&&!r.sku)r.u=0;if(r.u==='')throw Error('此平台尚未設定售價，請先建檔或指定成交價。');for(let k of nums){if((k==='ship'||k==='storage')&&(r[k]===''||r[k]===null)){r[k]=null;continue}if(String(r[k]).trim()===''||!Number.isFinite(+r[k])||+r[k]<0)throw Error(fields.find(([key])=>key===k)[1]+' 須填非負數字。');r[k]=+r[k]}if(r.vr>1)throw Error('廠商折數須介於 0 到 1，無折扣填 1，九折填 0.9。');if(r.q<1||!Number.isInteger(r.q))throw Error('數量須為正整數。');r.vr*=100;setMode(r,r.vendorShip);return r}
function modal(title,html,submit){let d=el('dialog');d.innerHTML='<form id="edit"><h2>'+title+'</h2>'+html+'<p id="err" style="color:#ab4000"></p><div class="filters"><button type="button" onclick="el(\'dialog\').close()">取消</button><button class="primary">儲存</button></div></form>';d.showModal();el('edit').onsubmit=async e=>{e.preventDefault();try{submit(Object.fromEntries(new FormData(e.target)));await save();d.close();render()}catch(ex){el('err').textContent=ex.message}}}
function promptEntry(title,html){
 const d=el('dialog');d.innerHTML='<h2>'+title+'</h2><div class="section">'+html+'</div><button type="button" onclick="this.closest(&quot;dialog&quot;).close()">關閉</button>';d.showModal()
}
function startManualEntry(){
 if(el('userRole').textContent==='檢視者'){promptEntry('此帳號為檢視者','建立明細需要管理員或經理權限。');return}
 if(!data.length&&!isTikTok()){promptEntry('尚無商品 SKU','請先在商品資料庫建立商品。 <button onclick="this.closest(&quot;dialog&quot;).close();go(0)">前往商品資料庫</button>');return}
 if(periodMode!=='單月'){promptEntry('選擇建檔月份','<label>結算月份<input id="entryMonth" type="month" required value="'+bounds()[0]+'"></label><button class="primary" onclick="chooseEntryMonth()">繼續建檔</button>');return}
 if(!db.params[month]){promptEntry(month+' 尚未設定月結參數','請儲存該月的匯率及平台費率，再回月結工作台建檔。 <button class="primary" onclick="this.closest(&quot;dialog&quot;).close();go(4)">前往本月參數設定</button>');return}
 entry()
}
function chooseEntryMonth(){let input=el('entryMonth');if(!input.reportValidity())return;month=input.value;periodMode='單月';el('dialog').close();render();startManualEntry()}
function entry(old){if(old)old=db.entries.find(e=>e.id===old.id)||old;const share=old?warehouseShares().get(old.id):undefined;let r=old?{...old,storage:share?.storage??old.storage,vr:old.vr/100}:{u:'',q:1,vr:1,disc:0,points:0};modal(old?'修改月結明細':'手動建立月結明細','<small>'+platform+' · '+(old?.month||month)+'　｜　運費與倉儲留空代表待帳</small><label>日幣單價來源<select name="priceSource" onchange="if(this.value===&quot;catalog&quot;)this.form.elements.u.value=platformPrice(product(this.form.elements.sku.value),platform,&quot;'+(old?.month||month)+'&quot;)"><option value="catalog">跟隨商品主檔</option><option value="manual" '+(old&&old.priceSource!=='catalog'?'selected':'')+'>指定成交價</option></select></label>'+(isTikTok()?'<label>SKU ID（TikTok）<input name="tikId" value="'+esc(r.tikId||product(r.sku)?.[9])+'" oninput="typeTik(this,&quot;'+(old?.month||month)+'&quot;)"></label>':'')+fields.map(([k,h])=>'<label>'+h+(k==='sku'?'<input name="sku" list="skuItems" autocomplete="off" placeholder="輸入 SKU 編號" '+(isTikTok()?'':'required')+' value="'+esc(r.sku)+'" oninput="const item=product(this.value);this.form.elements.vendorShip.value=followSKU;this.form.elements.u.value=platformPrice(item,platform,&quot;'+(old?.month||month)+'&quot;);this.form.elements.priceSource.value=&quot;catalog&quot;"><datalist id="skuItems">'+data.map(x=>'<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>').join('')+'</datalist>' :k==='vendorShip'?'<select name="vendorShip">'+opts([followSKU,...shipModes],old?modeInput(old):followSKU)+'</select>':'<input name="'+k+'" '+(k==='storage'&&share?'readonly title="依當月倉儲帳單自動分攤" ':'')+(k==='u'?'oninput="this.form.elements.priceSource.value=&quot;manual&quot;" ':'')+(nums.includes(k)?'type="number" step="any" min="0"':'')+' value="'+esc(r[k])+'">')+'</label>').join(''),v=>{matchTikRow(v);if(v.priceSource==='catalog')v.u='';let x={...validate(v,old?.month||month),platform,month:old?.month||month,id:old?.id||crypto.randomUUID()};if(old&&old.order===x.order&&old.sku===x.sku)x.shipOverride=!!db.entries.find(e=>e.id===old.id)?.shipOverride||old.ship!==x.ship;if(old?.trackingOverride&&old.shipment===x.shipment)x.trackingOverride=true;if(share)x.storage=null;if(old)db.entries[db.entries.findIndex(e=>e.id===old.id)]=x;else db.entries.push(x);syncBills(db,new Set([freightKey(x),...(old?[freightKey(old)]:[])]));selected=x.id;pendingOnly=false;query='';vendor=''})}
function feePayer(v,m){
 const scoped=effective(v.platformPayers?.[platform],m);if(scoped)return scoped;
 const start=Object.keys(v.feeTerms||{}).filter(k=>k<=m).sort().pop();
 return start?v.feeTerms[start]:'我方';
}
function feeBoxes(){return [...document.querySelectorAll('[data-vendor-fee]')]}
function updateFeeChecks(){
 const boxes=feeBoxes(),count=boxes.filter(b=>b.checked).length;
 el('feeAll').checked=!!count&&count===boxes.length;
 el('feeAll').indeterminate=count>0&&count<boxes.length;
 el('feeBulk').disabled=!count;el('feeBulk').textContent='批量修改平台手續費負擔方（'+count+'）';
}
function openFeeBulk(){
 const vendors=feeBoxes().filter(b=>b.checked).map(b=>db.vendors[Number(b.value)]);
 if(!vendors.length)return;
 modal('批量修改平台手續費負擔方','<p>已選 '+vendors.length+' 家廠商：'+vendors.map(v=>esc(v.name)).join('、')+'</p><label>生效月份<input required type="month" name="start" value="'+esc(month)+'"></label><label>平台手續費負擔方<select required name="payer"><option value="">請選擇</option>'+opts(['我方','廠商'],'')+'</select></label><p>套用到 '+esc(platform)+'，自生效月起至下一筆已設定的變更前。</p>',x=>{
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.start)||!['我方','廠商'].includes(x.payer))throw Error('請確認月份與負擔方。');
 for(const v of vendors){v.platformPayers={...v.platformPayers,[platform]:{...v.platformPayers?.[platform],[x.start]:x.payer}}}
 });
}
function vendorForm(i){let v=db.vendors[i]||{};modal(v.name?'編輯廠商':'建立廠商主檔','<label>專案類型<select name="project"><option value="">未分類</option>'+opts(db.projects,v.project)+'</select></label><label>廠商名稱<input required name="name" '+(v.name?'readonly':'')+' value="'+esc(v.name)+'"></label><label>結算方式<select name="mode">'+opts(['固定供應價','代銷抽成'],v.mode)+'</select></label><label>代銷抽成率（%）<input type="number" min="0" max="100" required step="any" name="rate" value="'+(v.rate||0)+'"></label><label>備註<input name="note" value="'+esc(v.note)+'"></label>',x=>{x.name=x.name.trim();if(!x.name||db.vendors.some((a,j)=>a.name===x.name&&j!==i))throw Error('請填寫唯一的廠商名稱。');x.rate=Number(x.rate);if(v.name)db.vendors[i]={...v,...x};else db.vendors.push({...x,members:{[platform]:true}})})}
const heads=['平台','結算月份','明細ID',...fields.map(f=>f[1]),'整列利潤(TWD)','單件利潤(TWD)','利潤率','專案類型','單價來源'];
function exportCSV(){const state=orderStates(rows());const lines=[[...heads,...(isTikTok()?['SKU ID']:[]),'平台手續費負擔方','平台手續費(TWD)','訂單核對狀態','整筆訂單利潤(TWD)','本列客付運費收入(TWD)','運費成本來源','本列訂單處理費','本列複合件處理費','銷售認列入庫費','本列分攤棧板費','扣訂單處理及出貨作業費後利潤'],...visible().map(r=>[platform,r.month,r.id,...fields.map(([k])=>k==='vendorShip'?modeInput(r):k==='vr'?r.vr/100:r[k]),r.pending?'':r.profit.toFixed(2),r.pending?'':(r.profit/r.q).toFixed(2),r.pending||!r.rev?'':pct(r.profit/r.rev),project(r.v),r.priceSource==="catalog"?"商品主檔":"指定成交價",...(isTikTok()?[r.tikId||product(r.sku)?.[9]||'']:[]),r.payer,r.fee.toFixed(2),state.get(orderKey(r)).pending?'待處理異常':'已核對',state.get(orderKey(r)).pending?'':state.get(orderKey(r)).profit.toFixed(2),r.income||0,r.shipLabel,...(r.whParts||['','','','']),r.whParts&&!r.pending?(r.profit+r.whParts[2]+r.whParts[3]).toFixed(2):''])];let blob=new Blob(['\ufeff'+lines.map(a=>a.map(c=>'"'+String(c??'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=platform+'-'+periodLabel()+'-'+viewNames[orderView]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function parseCSV(s){let rows=[],row=[],v='',quoted=false;s=s.replace(/^\ufeff/,'');for(let i=0;i<s.length;i++){let c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(!quoted&&c===','){row.push(v);v=''}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&s[i+1]==='\n')i++;row.push(v);if(row.some(Boolean))rows.push(row);row=[];v=''}else v+=c}if(quoted)throw Error('CSV 引號未閉合');row.push(v);if(row.some(Boolean))rows.push(row);return rows}
function csvMonth(raw){
 const original=String(raw??'').trim();
 const fail=reason=>{throw Error('月份「'+original+'」'+reason+'。請填年份在前的日期，例如 2026/11/03。')};
 let value=original.normalize('NFKC').trim();
 // Keep the calendar date written in the file, including for timestamps with a time zone.
 value=value.replace(/[T\s]+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}:?\d{2})?$/i,'').trim();
 const roc=/^民國\s*/.test(value);
 value=value.replace(/^民國\s*/,'').replace(/年\s*/g,'/').replace(/月\s*/g,'/').replace(/日$/,'').replace(/\/$/,'').trim();
 function checked(y,m,d=1){
  y=Number(y);m=Number(m);d=Number(d);
  if(y<1000||y>9999||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())fail('不是有效日期');
  return y+'-'+String(m).padStart(2,'0');
 }
 let parts=value.match(/^(\d{3,4}|\d{1,2}(?=\/))[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/);
 if(parts&&(parts[1].length>=3||roc))return checked(+parts[1]+(roc||parts[1].length===3?1911:0),parts[2],parts[3]);
 if(roc)fail('無法辨識民國日期');
 parts=value.match(/^(\d{4})(\d{2})(\d{2})?$/);
 if(parts)return checked(parts[1],parts[2],parts[3]);
 parts=value.match(/^(\d{1,2})[-/.](?:(\d{1,2})[-/.])?(\d{4})$/);
 if(parts){
  const a=+parts[1],b=+parts[2];
  if(!parts[2])return checked(parts[3],a);
  if(a<=12&&b<=12&&a!==b)fail('的月與日順序不明');
  return checked(parts[3],a>12?b:a,a>12?a:b);
 }
 if(/^\d{5}(?:\.\d+)?$/.test(value)){
  const date=new Date(Date.UTC(1899,11,30)+Math.floor(Number(value))*86400000);
  return checked(date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate());
 }
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 parts=value.toLowerCase().replace(/,/g,'').split(/[\s/-]+/);
 const idx=parts.findIndex(p=>/^[a-z]+$/.test(p)&&months.includes(p.slice(0,3))),yearIdx=parts.findIndex(p=>/^\d{4}$/.test(p));
 if(idx>=0&&yearIdx>=0&&[2,3].includes(parts.length)){
  const day=parts.filter((_,i)=>i!==idx&&i!==yearIdx)[0]||'1';
  if(/^\d{1,2}$/.test(day))return checked(parts[yearIdx],months.indexOf(parts[idx].slice(0,3))+1,day);
 }
 fail('無法辨識');
}

function monthlyImportPlan(text){
 const [header,...records]=parseCSV(text);
 if(!header)throw Error('CSV 是空白的。');
 const h=header.map(k=>k.trim()==='廠商折數(%)'?'廠商折數(倍率)':k.trim());
 const missing=heads.slice(0,-5).filter(k=>!h.includes(k)&&!(isTikTok()&&k==='SKU管理編號'&&h.includes('SKU ID')));
 if(missing.length)throw Error('缺少欄名：'+missing.join('、'));
 if(!records.length)throw Error('只有標題，請從第 2 列起填入交易。');
 const currentFreight=shipAmounts();
 const entries=db.entries.slice(),skipped=[];let accepted=0;
 records.forEach((a,i)=>{
 const get=k=>(a[h.indexOf(k)]??'').trim();
 const r=Object.fromEntries(fields.map(([k,label])=>[k,get(label)]));
 const source=get('單價來源');r.priceSource=source==='商品主檔'||!r.u?'catalog':'manual';if(r.priceSource==='catalog')r.u='';
 const id=get('明細ID')||crypto.randomUUID(),j=entries.findIndex(e=>e.id===id);
 const existing=entries[j];
 const problems=[];
 let m=existing?.month;
 if(!m){try{m=csvMonth(get('結算月份'))}catch(error){problems.push(error.message)}}
 if(a.length!==h.length)problems.push('資料欄數與表頭不同');
 if(isTikTok()){r.tikId=h.includes('SKU ID')?get('SKU ID'):(existing?.tikId||'');try{matchTikRow(r)}catch(e){problems.push(e.message)}}
 if(!r.sku&&isTikTok()&&r.tikId){}else if(!r.sku)problems.push('缺少 SKU 管理編號');else if(!product(r.sku))problems.push('商品主檔查無此 SKU');
 if(!r.order)problems.push('缺少訂單編號');
 if(get('平台')!==platform)problems.push('平台與目前頁面不符');
 if(m&&!existing&&!inPeriod(m))problems.push('結算月份不在所選期間');
 if(m&&!db.params[m])problems.push('該月尚未設定月結參數');
 
 if(existing&&existing.platform!==platform)problems.push('明細 ID 屬於其他平台');
 if(!r.vendorShip&&j>=0)r.vendorShip=modeInput(entries[j]);
 try{if(existing&&r.priceSource==="catalog"&&platformPrice(product(r.sku),platform,m)==="")r.u=product(r.sku)?.[5]??existing.u;validate(r,m)}catch(e){if(!/請填訂單編號|運費負擔方/.test(e.message))problems.push(e.message)}
 if(problems.length){skipped.push([i+2,r.order||'（空白）',r.sku||'（空白）',problems.join('；')]);return}
 const record={...r,id,platform,month:m};
 const sameLine=existing&&existing.order===r.order&&existing.sku===r.sku;
 const priorCost=sameLine?(currentFreight.get(id)?.ship??existing.ship):null;
 const changedCost=r.ship!==null&&(!sameLine||Math.abs(r.ship-(priorCost??-1))>0.000001);
 const changedNumber=!!r.shipment&&r.shipment!==(sameLine?existing.shipment:'');
 record.shipOverride=!!(sameLine&&existing.shipOverride)||changedCost||(changedNumber&&r.ship!==null);
 if(changedNumber&&r.ship===null)record.trackingOverride=true;
 else if(sameLine&&existing.trackingOverride&&r.shipment===existing.shipment)record.trackingOverride=true;
 if(j<0)entries.push(record);else entries[j]=record;accepted++
 });
 return {entries,skipped,accepted,header,failedRows:skipped.map(row=>records[row[0]-2])}
}
async function importCSV(file){
 if(!file)return;
 try{const plan=monthlyImportPlan(await file.text());
 if(plan.accepted){const before=new Map(db.entries.map(r=>[r.id,r])),affected=new Set();
 for(const row of plan.entries){const old=before.get(row.id);if(old!==row){affected.add(freightKey(row));if(old)affected.add(freightKey(old))}}
 db.entries=plan.entries;syncBills(db,affected);await save();render()}
 const d=el('dialog');d.innerHTML='<h2>月結明細匯入結果</h2><p>已匯入 '+plan.accepted+' 筆，略過 '+plan.skipped.length+' 筆。</p>'+
 (plan.skipped.length?'<button id="monthlyErrors">下載錯誤項目 CSV</button>'+table(['CSV 列號','訂單編號','SKU','略過原因'],plan.skipped.map(row=>row.map(esc))):'')+'<button type="button" onclick="this.closest(&quot;dialog&quot;).close()">關閉</button>';if(plan.skipped.length)el('monthlyErrors').onclick=()=>downloadErrors(plan,file.name);d.showModal()
 }catch(e){alert(e.message)}finally{el('file').value=''}
}

function newSetting(isPlatform){
 const label=isPlatform?'平台':'專案類型';
 modal('新增'+label,'<label>'+label+'名稱<input name="name" maxlength="40" required></label>'+(isPlatform?'<label>'+month+' 平台抽成率（%）<input name="rate" type="number" required min="0" max="100" step="any"></label><small>其他已登錄月份初始為 0%，可逐月調整。</small>':''),v=>{
 const name=v.name.trim(),list=isPlatform?platforms:db.projects;
 if(!name||/[<>&"']/.test(name)||list.some(x=>x.toLowerCase()===name.toLowerCase()))throw Error('請輸入不重複的名稱，並避免使用引號或特殊符號。');
 list.push(name);if(isPlatform){db.platforms=[...platforms];for(const [m,p] of Object.entries(db.params))p.rates.push(m===month?Number(v.rate):0)}
 })
}
function importReport(header,lines){
 return {header,accepted:lines.length,skipped:[],failedRows:[],reject(i,message){
 this.accepted--;this.skipped.push([i+2,'','',message]);this.failedRows.push(lines[i])
 }}
}
function downloadErrors(report,filename){
 const lines=[['資料列','略過原因',...report.header],...report.skipped.map((error,i)=>[error[0],error[3],...report.failedRows[i]])];
 const csv=lines.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=filename.replace(/\.csv$/i,'')+'-略過項目.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function showImportReport(report,filename){
 const dialog=el('dialog');
 dialog.innerHTML='<h2>CSV 匯入結果</h2><p>已匯入 '+report.accepted+' 筆，略過 '+report.skipped.length+' 筆。</p>'+
 (report.skipped.length?'<button id="downloadFailed" class="primary">下載錯誤項目 CSV</button>'+table(['CSV 列號','原因'],report.skipped.map(r=>[r[0],esc(r[3])])):'')+
 '<button onclick="this.closest(&quot;dialog&quot;).close()">關閉</button>';
 if(report.skipped.length)el('downloadFailed').onclick=()=>downloadErrors(report,filename);
 dialog.showModal()
}
function apportionBills(bills,targets){
 const cents=bills.reduce((sum,x)=>sum+x.cents,0);
 if(!Number.isSafeInteger(cents))throw Error('運費總額過大。');
 if(!targets.length)return {reason:'待月結明細',parts:[]};
 if(new Set(targets.map(r=>r.month)).size>1)return {reason:'訂單跨多個結算月份，請核對',parts:[]};
 const weights=targets.map(r=>product(r.sku)?.[4]*r.q);
 if(weights.some(w=>!Number.isFinite(w)||w<=0))return {reason:'待補商品淨重或件數',parts:[]};
 const total=weights.reduce((a,b)=>a+b,0),shares=weights.map(w=>cents*w/total),parts=shares.map(Math.floor);
 const orderByRemainder=shares.map((v,j)=>j).sort((a,b)=>(shares[b]-parts[b])-(shares[a]-parts[a]));
 const rest=cents-parts.reduce((a,b)=>a+b,0);for(let j=0;j<rest;j++)parts[orderByRemainder[j]]++;
 return {reason:'',parts};
}
function applyBills(bills,targets,changes){
 const original=targets;
 targets=targets.filter(r=>!fixedRule(product(r.sku))||r.shipOverride);
 if(original.length&&!targets.length)return bills.map(b=>({...b,pendingReason:'訂單已採固定運費，請核對運單',month:original[0].month}));
 if(new Set(targets.map(rowMode)).size>1||bills.some(b=>b.targetIds)){
  const sums=new Map(),names=new Map();
  const saved=bills.map(b=>{
   const selected=targets.filter(r=>b.targetIds?.includes(r.id));
   if(!selected.length||selected.length!==b.targetIds?.length)return {...b,pendingReason:'待指定出貨商品'};
   const {reason,parts}=apportionBills([b],selected);
   if(!reason)selected.forEach((r,i)=>{sums.set(r.id,(sums.get(r.id)||0)+parts[i]);names.set(r.id,[...(names.get(r.id)||[]),b.shipment])});
   return {...b,pendingReason:reason,month:selected[0].month};
  });
  const pending=saved.some(b=>b.pendingReason);
  targets.forEach(r=>changes.set(r.id,{shipment:(names.get(r.id)||[]).join('、'),ship:pending||!sums.has(r.id)?null:sums.get(r.id)/100}));
  return saved;
 }
 const {reason,parts}=apportionBills(bills,targets),shipment=bills.map(b=>b.shipment).join('、');
 targets.forEach((r,i)=>changes.set(r.id,{shipment,ship:reason?null:parts[i]/100}));
 return bills.map(b=>({...b,pendingReason:reason,month:reason?'':targets[0].month}));
}
const freightKey=r=>JSON.stringify([r.platform,r.order]);
function syncBills(state,affected){
 rematch(state);
 const groups=new Map(),orders=new Map(),changes=new Map();
 for(const b of state.freightCharges||[]){const k=freightKey(b);if(affected&&!affected.has(k))continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b)}
 if(!groups.size)return;
 for(const r of state.entries){const k=freightKey(r);if(!groups.has(k))continue;if(!orders.has(k))orders.set(k,[]);orders.get(k).push(r)}
 state.freightCharges=state.freightCharges.filter(b=>!groups.has(freightKey(b)));
 for(const [k,bills] of groups)state.freightCharges.push(...applyBills(bills,orders.get(k)||[],changes));
 state.entries=state.entries.map(r=>!r.shipOverride&&changes.has(r.id)?{...r,...changes.get(r.id),...(r.trackingOverride?{shipment:r.shipment}:{})}:r);
}
function assignShipment(index){
 const bill=db.freightCharges[index],targets=db.entries.filter(r=>freightKey(r)===freightKey(bill));
 modal('指定出貨商品', '<p>'+esc(bill.shipment)+'</p>'+targets.map((r,i)=>'<label><input type="checkbox" name="r'+i+'">'+esc(r.sku)+' × '+r.q+'</label>').join(''),v=>{
 const chosen=targets.filter((_,i)=>v['r'+i]);if(!chosen.length)throw Error('請選取實際出貨商品。');
 bill.targetIds=chosen.map(r=>r.id);syncBills(db,new Set([freightKey(bill)]));
 });
}
function pendingBills(){
 const bills=(db.freightCharges||[]).filter(b=>b.platform===platform&&b.pendingReason);
 return bills.length?section('待配對或待分攤運費（'+bills.length+' 張）',table(['訂單編號','出貨單號','帳單月份','運費 TWD','狀態'],bills.map(b=>[esc(b.order),esc(b.shipment),esc(b.billMonth)||'—',nt(b.cents/100),esc(b.pendingReason)+(b.pendingReason==='待指定出貨商品'?'<button onclick="assignShipment('+db.freightCharges.indexOf(b)+')">指定商品</button>':'')]))):'';
}
function allocateFreight(records, text){
 const [headers,...lines]=parseCSV(text),names=(headers||[]).map(x=>x.trim()),cols=[['訂單編號','reference'],['出貨單號','shipment no.'],['運費','運費(TWD)','運費（TWD）','amount (twd)']].map(options=>names.findIndex(h=>options.includes(h.toLowerCase())));
 if(cols.includes(-1)||!lines.length)throw Error('請提供含訂單編號、出貨單號、運費的 CSV 資料。');
 const billCol=names.indexOf("帳單月份");
 const report=importReport(headers,lines),acceptedByOrder=new Map();
 const scope=records.filter(r=>r.platform===platform);
 const orders=new Map(),owners=new Map(),charges=new Map(),affected=new Set(),incoming=new Map();
 const key=(order,shipment)=>JSON.stringify([order,shipment]);
 for(const r of scope){
  if(!orders.has(r.order))orders.set(r.order,[]);
  orders.get(r.order).push(r);
  if(r.shipment)owners.set(r.shipment,r.order);
 }
 // Earlier imports stored one shipment number and the allocated amount per line.
 for(const r of scope){
  if(r.shipment&&r.ship!=null){
   const k=key(r.order,r.shipment),prev=charges.get(k);
   charges.set(k,{order:r.order,shipment:r.shipment,cents:(prev?.cents||0)+Math.round(r.ship*100)});
  }
 }
 const ledger=(db.freightCharges||[]).filter(x=>x.platform===platform);
 for(const order of new Set(ledger.map(x=>x.order))){
  for(const [k,v] of charges)if(v.order===order)charges.delete(k);
 }
 for(const x of ledger){charges.set(key(x.order,x.shipment),x);owners.set(x.shipment,x.order)}
 for(const [i,row] of lines.entries()){try{
  const fail=m=>{throw Error(m)};
  const [order,shipment,raw]=cols.map(k=>(row[k]||'').trim());
  const amount=raw.replaceAll(',',''),cents=Math.round(Number(amount)*100);
  if(!order||!shipment||!/^\d+(\.\d{1,2})?$/.test(amount)||!Number.isSafeInteger(cents))fail('請確認單號與運費。');
  if(owners.has(shipment)&&owners.get(shipment)!==order)fail('出貨單號已連結其他訂單。');
  if(incoming.has(shipment)&&incoming.get(shipment)!==cents)fail('同一出貨單在同一檔案出現不同運費。');
  if(row.length!==headers.length)fail("欄數與表頭不同");
  const rawMonth=(row[billCol]||'').trim();
  const billMonth=rawMonth?csvMonth(rawMonth):'';
  incoming.set(shipment,cents);owners.set(shipment,order);affected.add(order);
  charges.set(key(order,shipment),{...charges.get(key(order,shipment)),order,shipment,cents,billMonth:billMonth||charges.get(key(order,shipment))?.billMonth||''});
  if(!acceptedByOrder.has(order))acceptedByOrder.set(order,[]);acceptedByOrder.get(order).push(i);
 }catch(e){report.reject(i,e.message)}
 }
 const changes=new Map(),saved=(db.freightCharges||[]).filter(x=>x.platform!==platform||!affected.has(x.order));
 for(const order of affected){try{
  const bills=[...charges.values()].filter(x=>x.order===order);
  saved.push(...applyBills(bills.map(b=>({...b,platform})),orders.get(order)||[],changes));
 }catch(e){for(const i of acceptedByOrder.get(order))report.reject(i,e.message);saved.push(...ledger.filter(x=>x.order===order))}
 }
 return {changes,saved,report}
}
async function freight(file){if(!file)return;const m=month,p=platform;try{const text=await file.text();if(m!==month||p!==platform||page!==2)return;const {changes,saved,report}=allocateFreight(db.entries,text);if(report.accepted){db.freightCharges=saved;for(const e of db.entries)if(changes.has(e.id)&&!e.shipOverride)Object.assign(e,changes.get(e.id),e.trackingOverride?{shipment:e.shipment}:{});await save();render()}showImportReport(report,file.name)}catch(e){el('freightResult').textContent=e.message+'　本次匯入未寫入。'}}
let periodMode='單月',since=month,until=month,year=month.slice(0,4);
function bounds(){return periodMode==='單月'?[month,month]:periodMode==='整年度'?[year+'-01',year+'-12']:[since,until]}
function inPeriod(m){let [a,b]=bounds();return m>=a&&m<=b}
function periodLabel(){return [...new Set(bounds())].join(' 至 ')}
function setPeriod(mode){periodMode=mode;if(mode==='月份區間'){since=month;until=month}if(mode==='整年度')year=month.slice(0,4);render()}
function periodUI(){return '<label>期間 <select onchange="setPeriod(this.value)">'+opts(['單月','月份區間','整年度'],periodMode)+'</select></label>'+(periodMode==='單月'?'<input aria-label="結算月份" type="month" value="'+month+'" onchange="if(this.value)scope(platform,this.value)">':periodMode==='整年度'?'<input aria-label="年度" type="number" min="1000" max="9999" value="'+year+'" onchange="if(this.validity.valid&&this.value.length===4){year=this.value;render()}">':'<label>起月 <input type="month" value="'+since+'" onchange="if(this.value){since=this.value;if(until<since)until=since;render()}"></label><label>迄月 <input type="month" min="'+since+'" value="'+until+'" onchange="if(this.value>=since){until=this.value;render()}else this.value=until"></label>')}
const schemas={income:['平台','結算月份','訂單編號','實收運費(JPY)'],product:['SKU管理編號','專案類型','廠商名','商品名','台幣供應價','日幣單價','發貨地','商品淨重(g)','日本國內運費負擔方式'],log:['平台','結算月份','明細ID','訂單編號','出貨單號','SKU管理編號','分攤運費(TWD)','分攤倉儲費(TWD)','運費負擔方'],vendor:['專案類型','廠商名','結算方式','抽成率(%)','備註']};
const costHeaders=['平台','結算月份','廠商名','商品結算額','代付運費扣回','代付倉儲扣回','調整額','廠商負擔平台手續費','最終應付'];schemas.cost=costHeaders;
function costRows(){let rs=rows(),out=[];for(let m of Object.keys(db.params).filter(inPeriod).sort()){for(let v of db.vendors){let a=rs.filter(r=>r.month===m&&r.v===v.name),x=db.vendorCosts.find(x=>x.platform===platform&&x.month===m&&x.vendor===v.name);if(!a.length&&!x)continue;let cost=sum(a,'cost'),ship=sum(a.filter(r=>r.vendorShip),'ship'),storage=x?.storage||0,adjust=x?.adjust||0;out.push([platform,m,v.name,+cost.toFixed(2),+ship.toFixed(2),storage,adjust,+sum(a,'vendorFee').toFixed(2),+(cost-ship-storage-sum(a,'vendorFee')+adjust).toFixed(2)])}}return out}
function transferTools(){let kinds=page===0?[['product','商品主檔']]:page===2?(logisticsTab==='income'?[['income','客付運費收入']]:logisticsTab==='warehouse'?[['warehouse','共用倉儲月帳單']]:[['log','運費與倉儲明細']]):[['cost','廠商成本對帳'],['vendor','廠商主檔']];return ' <select aria-label="CSV 資料類型" id="kind">'+kinds.map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select> <button onclick="el(\'transfer\').click()">↑ 匯入 CSV</button> <button onclick="downloadTable(el(\'kind\').value)">↓ 匯出 CSV</button><input id="transfer" hidden type="file" accept=".csv" onchange="uploadTable(this.files[0],el(\'kind\').value);this.value=String()">'}
function tableValues(kind){if(kind==='income')return incomeRecords().map(b=>[b.platform,b.month,b.order,b.amount]);if(kind==='warehouse')return warehouseHistory();if(kind==='cost')return costRows();if(kind==='vendor')return db.vendors.map(v=>[v.project,v.name,v.mode,v.rate,v.note]);if(kind==='product')return data.filter(eligible).map(([sku,name,v,c,w,u,q,o])=>[sku,project(v),v,name,c,o||'台灣',w,product(sku)?.[8]||'',product(sku)?.[9]||'',product(sku)?.[10]?.unit||'依運單',product(sku)?.[10]?.currency||'',product(sku)?.[10]?.amount??'',...priceColumns().map(col=>platformPrice(product(sku),col)) ]);return rows().map(r=>[platform,r.month,r.id,r.order,r.shipment,r.sku,r.ship,r.storage,modeInput(r)])}
function downloadTable(kind){let csv=[kind==='product'?[...schemas.product.filter(k=>k!=='日幣單價').map(k=>k==='日本國內運費負擔方式'?'運費負擔方':k),'SKU ID','固定運費計費方式','固定運費幣別','固定運費金額',...priceColumns()]:schemas[kind],...tableValues(kind)].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');let a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=({income:'客付運費收入',product:'商品主檔',vendor:'廠商主檔',cost:'廠商成本',warehouse:'共用倉儲月帳單',log:'運費與倉儲'})[kind]+(['cost','log'].includes(kind)?'_'+platform+'_'+periodLabel():'')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function productNumber(raw,field){
 let value=raw.normalize('NFKC').trim(),factor=1;
 if(field==='台幣供應價')value=value.replace(/^(?:NT\$|TWD)\s*/i,'');
 else if(field==='日幣單價')value=value.replace(/^(?:¥|JPY)\s*/i,'').replace(/\s*円$/,'');
 else if(/(?:kg|公斤)$/i.test(value)){factor=1000;value=value.replace(/\s*(?:kg|公斤)$/i,'')}
 else value=value.replace(/\s*(?:g|公克|克)$/i,'');
 const valid=/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)||/^\.\d+$/.test(value);
 const result=Number(value.replaceAll(',',''))*factor;
 if(!valid||!Number.isFinite(result))throw Error(field+' '+(raw?'讀到「'+raw+'」':'是空白')+'，請填入非負數字。');
 return result
}
function applyTable(text,kind){
 const [raw,...lines]=parseCSV(text);
 const label={income:'客付運費收入',product:'商品主檔',vendor:'廠商主檔',cost:'廠商成本對帳',warehouse:'共用倉儲月帳單',log:'運費與倉儲明細'}[kind];
 if(!raw)throw Error(label+'：CSV 是空白的。');
 const normalize=h=>h.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 const header=raw.map(h=>kind==='product'&&normalize(h)===normalize('運費負擔方')?normalize('日本國內運費負擔方式'):normalize(h)),indices=schemas[kind].map(h=>header.indexOf(normalize(h)));
 const missing=schemas[kind].filter((name,i)=>indices[i]<0&&!(kind==='warehouse'&&i>=1)&&!(kind==='product'&&name==='日幣單價')&&name!=='日本國內運費負擔方式'&&name!=='廠商負擔平台手續費');
 if(missing.length)throw Error(label+'缺少欄位：'+missing.join('、')+'。請確認選取的分頁與匯入類型。');
 if(!lines.length)throw Error(label+'：已辨識欄名，但第 2 列起沒有資料。請填寫至少一筆後再匯入。');

 const draft=structuredClone(db),catalog=structuredClone(data),seen=new Set();
 const report=importReport(raw,lines);let pendingKey;
 function number(v,negative=false){if(!v.trim()||!Number.isFinite(+v)||(!negative&&+v<0))throw Error('金額或數字格式有誤。');return +v}
 function unique(k){if(seen.has(k))throw Error('檔案內有重複識別資料。');pendingKey=k}
 lines.forEach((row,i)=>{pendingKey=undefined;try{
 if(row.length!==raw.length)throw Error("欄數與標題不一致。含千分位逗號的值請用 CSV 雙引號包住，或移除千分位。");
 const a=indices.map((j,i)=>schemas[kind][i]==='結算月份'?csvMonth(row[j]):(row[j]??'').trim());
 if(kind==='income'){const [p,m,order,value]=a;if(p!==platform||!order||!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))throw Error('請確認平台、訂單編號與月份');const key=JSON.stringify([p,order]);unique(key);const amount=number(value);draft.customerFreight??={};draft.customerFreight[key]={platform:p,order,month:m,amount}}
 else if(kind==='warehouse'){
 const [m,total]=a;unique(m);const parts=a.slice(4);
 let bill;
 if(parts.some(Boolean))bill=whBill(m,parts);
 else{if(typeof draft.warehouseBills?.[m]==='object')throw Error('此月已有分項帳單，請使用分項欄位更新。');bill=number(total);if(bill>999999999||Math.abs(bill*100-Math.round(bill*100))>0.00001)throw Error('金額最多兩位小數。')}
 draft.warehouseBills??={};draft.warehouseBills[m]=bill;
 }
 else if(kind==='product'){let [sku,projectName,v,name,c,u,origin,w]=a,master=draft.vendors.find(x=>x.name===v);if(!sku||!name||!origin||!master)throw Error('需填寫 SKU、商品名、發貨地及已建檔的廠商。');if(projectName&&projectName!==(master.project||'未分類'))throw Error('專案分類請先於廠商主檔更新。');unique(sku);let idx=catalog.findIndex(p=>p[0]===sku),p=[sku,name,v,productNumber(c,"台幣供應價"),productNumber(w,"商品淨重(g)"),catalog[idx]?.[5]??null,catalog[idx]?.[6]||1,origin,indices[8]>=0?a[8]:(catalog[idx]?.[8]||'')];if(p[8]&&!shipModes.includes(p[8]))throw Error('日本國內運費方式無效');const val=k=>(row[header.indexOf(normalize(k))]||'').trim();
 p[10]=header.includes(normalize('固定運費計費方式'))?fixedSettings(val('固定運費計費方式'),val('固定運費幣別'),val('固定運費金額'),origin):catalog[idx]?.[10]||null;p[9]=checkTikId(catalog,sku,header.includes(normalize('SKU ID'))?val('SKU ID'):catalog[idx]?.[9]||'');const pairs=platforms.filter(col=>val(col)!=='').map(col=>[col,productNumber(val(col),'平台售價')]);
 if(!pairs.length&&u&& !platforms.some(col=>header.includes(normalize(col))))pairs.push(['日本樂天',productNumber(u,'日幣單價')]);
 if(!pairs.length&&idx<0)throw Error('新商品請至少填一個平台售價。');setPrices(draft,sku,pairs);if(idx<0)catalog.push(p);else catalog[idx]=p}
 else if(kind==='vendor'){let [project,name,mode,rate,note]=a;if(!name||project&&!draft.projects.includes(project)||!['代銷抽成','固定供應價'].includes(mode)||number(rate)>100)throw Error('請確認廠商、專案、結算方式與抽成率。');unique(name);let idx=draft.vendors.findIndex(v=>v.name===name),v={name,project,mode,rate:+rate,note};if(idx<0)draft.vendors.push(v);else draft.vendors[idx]={...draft.vendors[idx],...v}}
 else{let [p,m]=a;if(p!==platform||!inPeriod(m)||!db.params[m])throw Error('請確認平台、所選期間與月結參數。');
 if(kind==='log'){let [,,id,order,shipment,sku,ship,storage,payer]=a;unique(id);let e=draft.entries.find(x=>x.id===id&&x.platform===p&&x.month===m&&x.order===order&&x.sku===sku);if(!e||!['我方','廠商',followSKU,...shipModes].includes(payer))throw Error('明細識別資料或運費負擔方有誤。');Object.assign(e,{shipOverride:true,shipment,ship:ship===''?null:number(ship),storage:storage===''?null:number(storage),});setMode(e,payer)}
 else{let vendor=a[2];if(!draft.vendors.some(v=>v.name===vendor))throw Error('廠商尚未建檔。');unique(JSON.stringify([m,vendor]));let item={platform:p,month:m,vendor,storage:number(a[5]),adjust:number(a[6],true)};draft.vendorCosts=draft.vendorCosts.filter(x=>x.platform!==p||x.month!==m||x.vendor!==vendor);draft.vendorCosts.push(item)}}
 if(pendingKey!==undefined)seen.add(pendingKey);
 }catch(e){report.reject(i,e.message)}});
 if(!report.accepted)return report;
 if(kind==='product'){linkLegacy(draft,catalog.filter(p=>{const old=product(p[0]);return old&&(skuMode(old)!==skuMode(p)||isJP(old)!==isJP(p))}));draft.catalog=catalog;data.splice(0,data.length,...catalog)}db=draft;if(kind==='product')syncBills(db);return report
}
async function uploadTable(file,kind){if(!file)return;try{const text=await file.text(),report=kind==='prices'?priceFile(text):applyTable(text,kind);if(report.accepted){await save();render()}showImportReport(report,file.name)}catch(e){alert(e.message)}}

function inputRow(title,name,value,type='text',locked=false){
 const numeric=type==='number'?' min="0" step="any"':'';
 return '<label>'+title+'<input required name="'+name+'" type="'+type+'"'+numeric+(locked?' readonly':'')+' value="'+esc(value??'')+'"></label>'
}
function productForm(i){
 const old=data[i]||[],vendors=db.vendors.map(v=>v.name);
 if(!vendors.length)return alert('請先建立廠商主檔。');
 modal(old.length?'編輯商品':'新增商品',
 inputRow('SKU 管理編號','sku',old[0],'text',!!old.length)+'<label>SKU ID（TikTok）<input type="text" name="tikId" value="'+esc(old[9])+'"></label>'+inputRow('完整商品名','name',old[1])+
 '<label>廠商<select name="vendor">'+opts(vendors,old[2])+'</select></label>'+
 inputRow('台幣供應價','cost',old[3],'number')+'<small>建檔至少填一個平台售價。</small>'+platforms.map((p,j)=>'<label>'+esc(p)+'（JPY）<input type="number" min="0" step="any" name="price'+j+'" value="'+platformPrice(old,p)+'"></label>').join('')+
 inputRow('發貨地','origin',old[7]||'台灣')+inputRow('商品淨重（g）','weight',old[4],'number')+'<label>運費負擔方<select name="jp"><option value="">依發貨地預設</option>'+opts(shipModes,old[8])+'</select></label><label>JP 運費計費<select name="unit">'+opts(['依運單','每件','每單'],old[10]?.unit||'依運單')+'</select></label><label>固定運費幣別<select name="currency">'+opts(['JPY','TWD'],old[10]?.currency||'JPY')+'</select></label><label>固定運費金額<input type="number" min="0" step="any" name="fixed" value="'+esc(old[10]?.amount)+'"></label>',
 v=>{const sku=v.sku.trim();if(!sku||!v.name.trim()||!v.origin.trim())throw Error('請填寫商品識別資料。');
 if(data.some((x,j)=>x[0]===sku&&j!==i))throw Error('此 SKU 已建檔。');
 const rule=fixedSettings(v.unit,v.currency,v.fixed,v.origin);const tikId=checkTikId(data,sku,v.tikId.trim());const pairs=platforms.flatMap((col,j)=>v['price'+j]===''?[]:[[col,Number(v['price'+j])]]);if(!old.length&&!pairs.length)throw Error('請至少填寫一個平台售價。');setPrices(db,sku,pairs.filter(([col,price])=>!old.length||platformPrice(old,col)!==price));
 const next=[sku,v.name.trim(),v.vendor,+v.cost,+v.weight,old[5]??null,old[6]||1,v.origin.trim(),v.jp,tikId,rule];
 if(old.length&&(skuMode(old)!==skuMode(next)||isJP(old)!==isJP(next)))linkLegacy(db,[old]);if(old.length)data[i]=next;else data.push(next);db.catalog=data.slice();syncBills(db)})
}
async function removeMaster(kind,i){
 const isProduct=kind==='product',label=isProduct?data[i][0]:db.vendors[i].name;
 const used=isProduct?db.entries.some(e=>e.sku===label):data.some(p=>p[2]===label)||db.vendorCosts.some(v=>v.vendor===label);
 if(used)return alert('此主檔已有關聯資料，請先確認商品或結算紀錄。');
 if(!confirm('確定刪除「'+label+'」？'))return;
 if(isProduct){data.splice(i,1);db.catalog=data.slice()}else db.vendors.splice(i,1);
 try{await save()}finally{render()}
}
function orderFreightForm(){
 modal('新增運費紀錄 · '+esc(platform),'<label>訂單編號<input required name="order" placeholder="輸入完整訂單編號"></label><label>訂單商品<select required name="id"></select></label><small id="orderMatch"></small>'+inputRow('出貨單號','shipment','')+inputRow('此列分攤運費（TWD）','amount','','number')+'<label>運費負擔方式<select name="payer">'+opts([followSKU,...shipModes],followSKU)+'</select></label>',v=>{
 const row=db.entries.find(r=>r.platform===platform&&r.order===v.order.trim()&&r.id===v.id);
 if(!row)throw Error('請選擇訂單商品。');row.ship=Number(v.amount);row.shipOverride=true;row.shipment=v.shipment.trim();setMode(row,v.payer);
 });
 const f=el('edit').elements;
 function select(){const row=db.entries.find(r=>r.id===f.id.value);f.amount.value=row?.ship??'';f.shipment.value=row?.shipment??'';f.payer.value=row?modeInput(row):followSKU;el('edit').querySelector('.primary').disabled=!row}
 function match(){const orders=db.entries.filter(r=>r.platform===platform&&r.order===f.order.value.trim());
 f.id.replaceChildren(new Option('請選擇商品',''),...orders.map(r=>new Option([r.month,r.sku,product(r.sku)?.[1],r.q+' 件',r.ship!=null?'已登錄':''].filter(Boolean).join(' ／ '),r.id)));
 el('orderMatch').textContent=orders.length?'符合 '+orders.length+' 列商品':f.order.value?'此平台查無完整訂單編號':'請先輸入訂單編號';select()}
 f.order.oninput=match;f.id.onchange=select;match();f.order.focus()
}
function costForm(field,index){
 if(field==='ship'&&index===undefined)return orderFreightForm();
 const shipping=field==='ship',name=shipping?'運費':'倉儲費',editing=index!==undefined;
 const available=editing?[db.entries[index]]:rows().filter(r=>r[field]===null);
 if(!available.length)return alert('目前期間的訂單商品皆已有'+name+'。可直接編輯，或先在月結明細建立訂單商品。');
 const record=available[0];
 modal((editing?'編輯':'新增')+name+'紀錄',
 '<label>訂單商品<select name="id">'+available.map(r=>'<option value="'+esc(r.id)+'">'+esc([r.month,r.order,r.sku].join(' ／ '))+'</option>').join('')+'</select></label>'+
 inputRow('分攤'+name+'（TWD）','amount',editing?record[field]:'','number')+
 (shipping?inputRow('出貨單號','shipment',record.shipment)+'<label>運費負擔方<select name="payer">'+opts([followSKU,...shipModes],modeInput(record))+'</select></label>':''),
 v=>{const target=db.entries.find(r=>r.id===v.id);target[field]=+v.amount;if(shipping){target.shipOverride=true;target.shipment=v.shipment.trim();setMode(target,v.payer)}})
 if(shipping&&!editing)el('edit').elements.id.onchange=e=>{const r=available.find(x=>x.id===e.target.value);el('edit').elements.shipment.value=r.shipment||'';el('edit').elements.payer.value=modeInput(r)}
}
async function removeCost(field,i){const r=db.entries[i];if(confirm('刪除 '+r.order+'／'+r.sku+' 的這筆費用？商品將回到成本待帳。')){r[field]=null;if(field==='ship')r.shipOverride=true;try{await save()}finally{render()}}}
function ops(edit,del){return '<div class="rowActions"><button onclick="'+edit+'">編輯</button><button class="danger" onclick="'+del+'">刪除</button></div>'}
function arrows(horizontal){
 const move=(symbol,label,x,y)=>'<button type="button" aria-label="'+label+'" title="'+label+'" onclick="this.closest(\'.railBox\').querySelector(\'.scroll\').scrollBy({left:'+x+',top:'+y+',behavior:\'smooth\'})">'+symbol+'</button>';
 return '<div class="sideRail">'+move('↑','向上捲動',0,-160)+move('↓','向下捲動',0,160)+'</div>'+(horizontal?'<div class="bottomRail">'+move('←','向左捲動',-260,0)+move('→','向右捲動',260,0)+'</div>':'')
}
function rail(html,horizontal){return '<div class="railBox">'+html+arrows(horizontal)+'</div>'}
const productFilters={project:'',sku:'',vendor:''};
let originFilter='';
function activeJP(){return [...document.querySelectorAll('.jpPick:not(:disabled)')].filter(b=>!b.closest('tr').hidden)}
function jpCount(){storeProductSelection();
 const boxes=activeJP(),n=boxes.filter(b=>b.checked).length,all=el('jpAll');
 all.disabled=!boxes.length;all.checked=!!n&&n===boxes.length;all.indeterminate=n>0&&n<boxes.length;
 const picks=[...document.querySelectorAll('.jpPick:checked')],jp=picks.filter(b=>isJP(data[+b.value])).length;el('jpBulk').disabled=!picks.length;el('jpBulk').textContent='批量修改運費負擔方（TW '+(picks.length-jp)+'、JP '+jp+'）';
}
function filterCatalog(){
 const count=el('catalogCount');
 if(!count)return;
 const norm=v=>String(v).normalize('NFKC').trim().toLowerCase();
 const filters=[productFilters.sku,productFilters.project,productFilters.vendor].map(norm);
 const rows=document.querySelectorAll('.productGrid tbody tr');let shown=0;
 for(const row of rows){
  const visible=eligible(data[Number(row.querySelector('.jpPick').value)]);
  row.hidden=!visible;if(visible)shown++;
 }
 jpCount();count.textContent='符合 '+shown+'／'+rows.length+' 筆';
}
function resetCatalogFilters(){pricePlatform='';priceSourceFilter='';originFilter='';for(const input of document.querySelectorAll('[data-catalog-filter]')){productFilters[input.dataset.catalogFilter]='';input.value=''}render()}
let pricePlatform='',priceSourceFilter='';

function priceColumns(){return pricePlatform?[pricePlatform]:platforms}
function eligible(p){
 const norm=x=>String(x??'').normalize('NFKC').trim().toLowerCase();
 return (!originFilter||(isJP(p)?'JP':'TW')===originFilter)&&[[p[0]+' '+p[1]+' '+(p[9]||''),productFilters.sku],[project(p[2]),productFilters.project],[p[2],productFilters.vendor]].every(([v,f])=>norm(v).includes(norm(f)))&&priceColumns().some(col=>!priceSourceFilter||(platformPrice(p,col)===''?'未設定':'已設定')===priceSourceFilter);
}
function setPrices(state,sku,pairs){
 state.productPrices??={};
 for(const [col,v] of pairs)state.productPrices[JSON.stringify([sku,col])]=v;
}
function priceFile(fileText){
 const [head,...records]=parseCSV(fileText);if(!head||!records.length)throw Error('請使用下載的欄名並提供至少一筆資料。');
 const cols=platforms.filter(p=>head.includes(p));if(!head.includes('SKU管理編號')||!cols.length||new Set(head).size!==head.length)throw Error('需包含 SKU管理編號與至少一個平台欄位。');
 const report=importReport(head,records),seen=new Set();
 records.forEach((row,i)=>{try{
 const get=h=>(row[head.indexOf(h)]||'').trim(),sku=get('SKU管理編號');
 if(row.length!==head.length||!product(sku))throw Error('請確認欄數與 SKU。');
 const pairs=cols.filter(col=>get(col)!=='').map(col=>[col,productNumber(get(col),'平台售價')]);
 if(!pairs.length)throw Error('沒有填寫平台售價。');
 const keys=pairs.map(([col])=>JSON.stringify([sku,col]));if(keys.some(k=>seen.has(k)))throw Error('檔案內重複的 SKU 與平台。');
 setPrices(db,sku,pairs);keys.forEach(k=>seen.add(k));
 }catch(e){report.reject(i,e.message)}});return report;
}
function exportPrices(){
 const cols=priceColumns(),csv=[['SKU管理編號','商品名',...cols],...data.filter(eligible).map(p=>[p[0],p[1],...cols.map(c=>platformPrice(p,c))])];
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='平台售價.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const pickedSkus=new Set();
function storeProductSelection(){
 for(const box of document.querySelectorAll('.jpPick')){
  const sku=data[+box.value]?.[0];
  if(box.checked)pickedSkus.add(sku);else pickedSkus.delete(sku);
 }
}
function productPage(){
 const controls=Object.entries({project:'專案類型',sku:'SKU 管理編號／SKU ID',vendor:'廠商'}).map(([key,label])=>'<label>'+label+' <input type="search" data-catalog-filter="'+key+'" placeholder="輸入關鍵字" value="'+esc(productFilters[key])+'" oninput="productFilters[this.dataset.catalogFilter]=this.value;filterCatalog()"></label>').join('');
 requestAnimationFrame(filterCatalog);
 return '<section class="card pad section filters">'+controls+'<label>顯示平台<select onchange="pricePlatform=this.value;render()"><option value="">全部平台</option>'+opts(platforms,pricePlatform)+'</select></label><label>售價來源<select onchange="priceSourceFilter=this.value;render()"><option value="">全部</option>'+opts(['已設定','未設定'],priceSourceFilter)+'</select></label><button onclick="resetCatalogFilters()">清除篩選</button><small id="catalogCount" aria-live="polite"></small></section>'+section('商品主檔　<small>'+data.length+' 個 SKU</small>','<button onclick="exportPrices()">匯出篩選售價 CSV</button> <button onclick="document.getElementById(&quot;priceUpload&quot;).click()">匯入平台售價 CSV</button><input id="priceUpload" hidden type="file" accept=".csv" onchange="uploadTable(this.files[0],&quot;prices&quot;);this.value=String()"> <div class="payerBar"><label>發貨地 <select onchange="originFilter=this.value;filterCatalog()"><option value="">全部</option>'+opts(['TW','JP'],originFilter)+'</select></label><button onclick="document.querySelectorAll(&quot;.jpPick&quot;).forEach(b=>b.checked=false);jpCount()">清除勾選</button><button class="primary" id="jpBulk" disabled onclick="bulkShipMode()">批量修改運費負擔方</button></div><div class="productGrid">'+rail(table(['<input type="checkbox" id="jpAll" aria-label="全選目前顯示的商品" onchange="activeJP().forEach(b=>b.checked=this.checked);jpCount()">','SKU 管理編號','SKU ID','商品名','專案類型','廠商','供應價／件',...priceColumns(),'發貨地','商品淨重','運費負擔方','操作'],data.map(([sku,name,v,c,w,price,q,o],i)=>{let chars=Array.from(name);return ['<input class="jpPick" type="checkbox" aria-label="勾選 '+esc(sku)+'" value="'+i+'" '+(pickedSkus.has(sku)?'checked':'')+' onchange="jpCount()">',esc(sku),esc(data[i][9]),'<span title="'+esc(name)+'">'+esc(chars.slice(0,20).join(''))+(chars.length>20?'…':'')+'</span>',esc(project(v)),esc(v),nt(c),...priceColumns().map(col=>{const value=platformPrice(data[i],col);return value===''?'':'¥'+n(value)}),esc(o||'台灣'),n(w)+' g',skuMode(data[i]),'<button onclick="priceForm('+i+')">平台售價</button>'+ops('productForm('+i+')',"removeMaster('product',"+i+")")]})),false)+'</div>')}
let logisticsTab='ship',warehouseMonth='',freightQuery=['','',''];
function logisticsTabs(){return '<div class="tabs">'+['ship','warehouse','income'].map((k,i)=>'<button class="'+(logisticsTab===k?'active':'')+'" onclick="logisticsTab=\''+k+'\';render()">'+['運費紀錄','倉儲紀錄','客付運費收入'][i]+'</button>').join('')+'</div>'}
function japanShippedSKUs(){return new Set(data.filter(isJP).map(p=>p[0]))}
const whExtras=['訂單處理費','複合件處理費','入庫處理費','入庫件數','棧板數','分段棧板（天數×板數）'];
function whDays(m){const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n,0)).getUTCDate()}
function whBill(m,values){
 const nums=values.slice(0,5).map((v,i)=>{
  if(!/^\d+(?:\.\d{1,2})?$/.test(String(v).trim())||+v>999999999||(i>=3&&!Number.isInteger(+v)))throw Error(whExtras[i]+' 請填有效非負數字');
  return +v;
 });
 const [order,units,inbound,received,pallets]=nums,segments=String(values[5]||'').trim(),days=whDays(m);
 let palletDays=days*pallets;
 if(segments){
  let covered=0;palletDays=0;
  for(const segment of segments.split(/[;；]/)){
   const match=segment.trim().match(/^(\d+)\s*[xX×*]\s*(\d+)$/);
   if(!match||+match[1]<1||+match[2]>999999)throw Error('分段請填「10×8;20×9」');
   covered+=+match[1];palletDays+=match[1]*match[2];
  }
  if(covered!==days)throw Error('分段天數合計應為 '+days+' 天');
 }
 return {order,units,inbound,received,pallets,segments,palletCost:palletDays*20};
}
function whStats(m,exempt=japanShippedSKUs()){
 const entries=db.entries.filter(r=>r.month===m&&!exempt.has(r.sku)),orders=new Map();
 for(const r of entries){const k=freightKey(r);if(!orders.has(k))orders.set(k,[]);orders.get(k).push(r)}
 return {entries,orders,q:sum(entries,'q'),count:orders.size};
}
function whTotal(b){return typeof b==='number'?b:b.order+b.units+b.inbound+b.palletCost}
function warehouseShares(){
 const exempt=japanShippedSKUs(),shares=new Map();
 for(const r of db.entries)if(exempt.has(r.sku))shares.set(r.id,{storage:0});
 for(const [m,b] of Object.entries(db.warehouseBills||{})){
  const {entries,orders,count}=whStats(m,exempt);
  if(!count)continue;
  if(typeof b==='number'){for(const [id,storage] of splitMoney(b,entries))shares.set(id,{storage});continue}
  const keys=[...orders.keys()].map(id=>({id,q:1}));
  const handling=splitMoney(b.order,keys),pallets=splitMoney(b.palletCost,keys),units=splitMoney(b.units,entries);
  for(const [k,items] of orders){
   const ord=splitMoney(handling.get(k),items),pal=splitMoney(pallets.get(k),items);
   for(const r of items){
    const parts=[ord.get(r.id),units.get(r.id),4*r.q,pal.get(r.id)];
    shares.set(r.id,{whParts:parts,storage:parts.reduce((a,v)=>a+v,0)});
   }
  }
 }
 return shares;
}
function whCompare(b,stats){
 const {count,q}=stats;
 return table(['費用（TWD）','帳單金額','按費率試算','差額'],[
 ['訂單處理費',b.order,35*count],['複合件處理費',b.units,3*q],['入庫處理費',b.inbound,4*b.received],['棧板費',b.palletCost,b.palletCost]
 ].map(([label,a,v])=>[label,nt(a),nt(v),nt(a-v)]))+
 line('每單訂單處理費／棧板費',count?nt(b.order/count)+' ／ '+nt(b.palletCost/count):'無出貨訂單')+
 line('每件複合件費／銷售認列入庫費',q?nt(b.units/q)+' ／ NT$4':'無出貨件數')+
 line('月帳單合計',nt(whTotal(b)))+line('帳單減銷售認列（含未分攤）',nt(count?b.inbound-4*q:whTotal(b)));
}
function warehouseHistory(){
 return Object.entries(db.warehouseBills||{}).sort(([a],[b])=>b.localeCompare(a)).map(([m,b])=>{
  const {q}=whStats(m),total=whTotal(b);
  return [m,total,q,q?+(total/q).toFixed(4):'',...(typeof b==='number'?Array(6).fill(''):[b.order,b.units,b.inbound,b.received,b.pallets,b.segments])];
 });
}
function whValues(form){return whExtras.map((_,i)=>form.elements['w'+i].value)}
function whPreview(form){try{el('whPreview').innerHTML=whCompare(whBill(form.billMonth.value,whValues(form)),whStats(form.billMonth.value))}catch(e){el('whPreview').textContent=e.message}}
function warehousePage(){
 const m=warehouseMonth||month,stats=whStats(m),old=db.warehouseBills?.[m],saved=old&&typeof old==='object'?old:null;
 const values=saved?[saved.order,saved.units,saved.inbound,saved.received,saved.pallets,saved.segments]:[35*stats.count,3*stats.q,'','',8,''];
 const fields=whExtras.map((label,i)=>'<label>'+label+' <input name="w'+i+'" '+(i===5?'placeholder="選填，例 10×8;20×9"':'type="number" min="0" required step="'+(i<3?'0.01':'1')+'"')+' value="'+esc(values[i])+'"></label>').join('');
 const form='<form oninput="if(event.target.name!==&quot;billMonth&quot;)whPreview(this)" onsubmit="saveWarehouse(event)"><label>結算月份 <input required type="month" name="billMonth" value="'+esc(m)+'" onchange="if(this.value){warehouseMonth=this.value;render()}"></label><p>各平台合計 '+stats.count+' 筆出貨訂單 · '+stats.q+' 件（排除 JP 出貨）</p><div class="filters">'+fields+'</div><p>棧板每日 NT$20，本月 '+whDays(m)+' 天。填寫分段時依分段天數及板數計算。</p><div id="whPreview">'+(saved?whCompare(saved,stats):'請填入當月帳單金額及入庫件數，包含零值。')+'</div><button class="primary">確認帳單並套用至本月明細</button></form>';
 const history=warehouseHistory().map(([m,total,q,avg])=>{
  const b=db.warehouseBills[m],stats=whStats(m),legacy=typeof b==='number';
  return [m,stats.count,q,legacy?'—':nt(b.order+b.units+b.inbound),legacy?'—':nt(b.palletCost),nt(total),avg===''?'—':n(avg),legacy?'舊制總額':'<details><summary>分項與單價</summary>'+whCompare(b,stats)+'</details>'];
 });
 return section('登錄共用倉儲月帳單',form)+section('歷月倉儲紀錄',table(['月份','出貨訂單','出貨件數','作業費小計','棧板費','帳單總額','平均／件','分攤明細'],history));
}
async function saveWarehouse(event){
 event.preventDefault();const form=event.target,m=form.billMonth.value;
 try{const bill=whBill(m,whValues(form));db.warehouseBills??={};db.warehouseBills[m]=bill;await save();render()}catch(e){alert(e.message)}
}
function whDetail(r){
 if(!r.whParts)return '';
 const [order,units,inbound,pallet]=r.whParts;
 return line('本列訂單處理費',nt(order))+line('本列複合件處理費',nt(units))+line('銷售認列入庫費（每件 NT$4）',nt(inbound))+line('本列分攤棧板費',nt(pallet))+line('扣訂單處理及出貨作業費後利潤',r.pending?'待帳':nt(r.profit+inbound+pallet));
}
function freightControls(){return '<div class="filters">'+['出貨單號','訂單編號','SKU'].map((v,i)=>'<label>'+v+' <input type="search" value="'+esc(freightQuery[i])+'" oninput="freightQuery['+i+']=this.value;filterFreight()"></label>').join('')+'<button onclick="freightQuery=[\'\',\'\',\'\'];render()">清除查詢</button><small id="freightCount"></small></div>'}
function filterFreight(){const body=el('freightGrid');if(!body)return;const rs=body.querySelectorAll('tbody tr'),terms=freightQuery.map(v=>v.trim().toLowerCase());let count=0;
 for(const r of rs){r.hidden=!terms.every((v,i)=>r.cells[i].textContent.toLowerCase().includes(v));if(!r.hidden)count++}
 el('freightCount').textContent='符合 '+count+'／'+rs.length+' 筆';body.querySelector('.scroll').scrollTop=0}

schemas.warehouse=['結算月份','總倉儲費用(TWD)','銷售件數','平均倉儲作業費(TWD/件)',...whExtras];
function logPage(field){
 const shipping=field==='ship',label=shipping?'運費':'倉儲',rs=rows().filter(r=>r[field]!==null);
 const title=label+'紀錄 <button class="primary addCost" onclick="costForm(\''+field+'\')">＋ 新增'+label+'紀錄</button>';
 const heads=shipping?['出貨單號','訂單編號','SKU','月份','商品分攤運費','單件運費','負擔方','操作']:['月份','訂單編號','SKU','件數','分攤倉儲費','操作'];
 return section(title,freightControls()+'<div id="freightGrid">'+rail(table(heads,rs.map(r=>{let i=db.entries.findIndex(x=>x.id===r.id);return [...(shipping?[esc(r.shipment),esc(r.order),esc(r.sku),r.month,nt(r.ship),nt(r.ship/r.q),rowMode(r)]:[r.month,esc(r.order),esc(r.sku),r.q,nt(r.storage)]),ops("costForm('"+field+"',"+i+")","removeCost('"+field+"',"+i+")")]})),false)+'</div>')
}
document.body.insertAdjacentHTML('beforeend','<dialog id="dialog" style="border:1px solid #ccd8e8;border-radius:12px;max-height:88vh;width:min(530px,94vw);color:#152647"><style>dialog::backdrop{background:#182b4755}dialog label{display:flex;align-items:center;justify-content:space-between;gap:10px}dialog label input,dialog select{width:55%}.heading{flex-wrap:wrap}.detail .line span,.detail .line b{overflow-wrap:anywhere}</style></dialog><input type="file" hidden accept=".csv" id="file" onchange="importCSV(this.files[0])">');

function startWorkspace(value,role){pickedSkus.clear();installState(value);month=Object.keys(db.params).sort().at(-1)||new Date().toLocaleDateString('sv-SE').slice(0,7);el('userRole').textContent={admin:'管理員',manager:'經理',viewer:'檢視者'}[role];render()}




