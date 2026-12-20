"use strict";
const Check = (() => {
 const fields=["Order","Line","Item","Currency","Amount"];
 const demo=[
 ["00042","01","A5 notebook","CHF","24,50"],
 ["00042","02","Brass clip"," chf ","3.00"],
 ["00043","01","Pencil case","CHF","18.00"],
 ["00043","01","Pencil case","CHF","18.00"],
 ["00044","01","Sketchbook","EUR","32,00"],
 ["00044","01","Sketchbook","EUR","23,00"],
 ["00045","01","100 writing sets","CHF","1,200"],
 ["00046","01","Refill sample","CHF","0"],
 ["00047","01","Return","EUR","-6.50"],
 ["00048","01","Envelope, large","CHF","6.75"],
 ["42","01","Label roll","CHF","5.40"],
 ["00050","01","Wire tray","EUR","17.90"],
 ["00051","01"," Seals ","eur","8.00"],
 ["00052","01","40 desk pads","CHF","1’240.00"]
 ];
 const currencies=new Set(["CHF","EUR","USD","GBP","CAD","AUD","NZD","SEK","NOK","DKK","PLN","CZK"]);
 const colnames=[
 ["order","orderid","order_no","ordernumber","orderno","commande","ordine","bestellnummer"],
 ["line","lineid","linenumber","lineno","orderline","riga","ligne","position"],
 ["item","product","article","sku","description","articolo","name","produkt"],
 ["currency","iso","currencycode","devise","valuta","währung"],
 ["amount","linetotal","total","totalamount","montant","totale","betrag"]];
 const id = value => value.trim().toLowerCase().replace(/[ _.-]/g,"");
 function mapping(head){
  return colnames.map(list=>{
   const found=head.map((label,i)=>list.map(id).includes(id(label))?i:-1).filter(i=>i>=0);
   return found.length===1?found[0]:-1;
  })
 }
 function parse(src,delimiter){
  if(typeof src!=="string" || src.length>2_000_000) throw Error("Use a text export up to 2 MB.");
  src=src.replace(/^\uFEFF/,"");
  if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(src)) throw Error("Use UTF-8 text without control characters.");
  if(!delimiter){
   const counts=new Map([[",",0],[";",0],["\t",0]]);
   let quoted=false;
   for(const ch of src){
    if(ch==='"') quoted=!quoted;
    else if(!quoted && (ch==="\n" || ch==="\r")) break;
    else if(!quoted && counts.has(ch)) counts.set(ch,counts.get(ch)+1);
   }
   const list=Array.from(counts).sort((a,b)=>b[1]-a[1]);
   if(!list[0][1] || list[0][1]===list[1][1]) throw Error("Select a separator, then check the header row.");
   delimiter=list[0][0];
  }
  const matrix=[];let row=[],buf="",quoted=false,closed=false,started=false;
  const push=()=>{row.push(buf);buf="";closed=false;started=false;if(row.length>50) throw Error("Use up to 50 columns.");};
  const finish=()=>{
    if(!started&&!row.length) return;
    push();
    if(matrix.length && row.length!==matrix[0].length)throw Error("Record "+(matrix.length+1)+" has "+row.length+" fields. Check the separator or quotes.");
    if(matrix.length>=5001)throw Error("Use up to 5,000 order lines.");
    matrix.push(row);row=[];
  };
  for(let i=0;i<src.length;i++){
   const c=src[i];
   if(quoted){
    if(c!=='"')buf+=c;
    else if(src[i+1]==='"'){buf+='"';i++;}
    else {quoted=false;closed=true;}
   }else if(c===delimiter){push();}
   else if(c==="\r"||c==="\n"){finish();if(c==="\r"&&src[i+1]==="\n")i++;}
   else if(c==='"'&&!started){quoted=true;started=true;}
   else if(c==='"'||closed)throw Error("Check the quotation marks in record "+(matrix.length+1)+".");
   else {buf+=c;started=true;}
  }
  if(quoted)throw Error("The final quoted field is missing a closing quote.");
  finish();
  if(matrix.length<2 || matrix[0].length<5)throw Error("Include a header and at least one order line with all five fields.");
  const head=matrix.shift();
  if(head.some(h=>!h.trim()||h.length>110)||new Set(head.map(t=>t.trim().toLowerCase())).size!==head.length)
    throw Error("Give every column a distinct heading of up to 110 characters.");
  if(matrix.some(r=>r.some(c=>c.length>20000)))throw Error("Shorten cells over 20,000 characters.");
  return {head,rows:matrix,map:mapping(head)};
 }
 function amount(value){
  let v=value.trim();
  if(!v)return {error:"Amount is missing"};
  if(/^[+-]?\d+[.,]\d{3}$/.test(v))return {error:"Check the decimal separator"};
  if(!/^-?(?:\d+|\d{1,3}(?:['’\u00a0\u202f ]\d{3})+|\d{1,3}(?:,\d{3})+\.\d{1,2}|\d{1,3}(?:\.\d{3})+,\d{1,2})(?:[.,]\d{1,2})?$/.test(v))return {error:"Check amount format"};
  if(/,\d{3}\.\d{1,2}$/.test(v))v=v.replaceAll(",","");
  else if(/\.\d{3},\d{1,2}$/.test(v))v=v.replaceAll(".","");
  v=v.replace(/['’\u00a0\u202f ]/g,"").replace(",",".");
  if(!/^-?\d+(?:\.\d{1,2})?$/.test(v))return {error:"Check amount format"};
  const [whole,part=""]=v.replace(/^-/,"").split(".");
  if(Number(whole)>9999999999)return {error:"Amount exceeds the limit"};
  const cents=(Number(whole)*100+Number(part.padEnd(2,"0")))*(v[0]==="-"?-1:1);
  return {cents:cents||0,text:decimal(cents)};
 }
 function decimal(cents){return (cents<0?"-":"")+Math.floor(Math.abs(cents)/100)+"."+String(Math.abs(cents)%100).padStart(2,"0");}
 function make(head,rows,map){
  if(map.length!==5||new Set(map).size!==5||map.some(i=>!Number.isInteger(i)||i<0||i>=head.length))throw Error("Choose a different column for each field.");
  return {head:head.slice(),map:map.slice(),data:rows.map((row,i)=>({n:i+2,raw:row.slice(),current:row.slice(),parked:false}))};
 }
 function inspect(state){
  const groups=new Map(), totals=new Map();
  const records=state.data.map(r=>{
   let [order,line,item,currency,rawAmount]=state.map.map(i=>r.current[i].trim());
   currency=currency.toUpperCase();
   const price=amount(rawAmount);
   const problems=[];
   if(!order)problems.push("Order is missing");
   if(!line)problems.push("Line is missing");
   if(!item)problems.push("Item is missing");
   if(!currencies.has(currency))problems.push("Check currency");
   if(price.error)problems.push(price.error);
   if([order,line,item].some(t=>/[\r\n\t]/.test(t)))problems.push("Remove the line break or tab");
   const normalized=[order,line,item,currency,price.text??rawAmount];
   const ready=r.current.slice(); state.map.forEach((c,j)=>ready[c]=normalized[j]);
   const key=JSON.stringify([order,line]);
   const rec={...r,normalized,ready,key,problems,cents:price.cents,
              changed:ready.some((v,i)=>v!==r.raw[i]),edited:r.current.some((v,i)=>v!==r.raw[i])};
   if(!r.parked && order && line){
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(rec);
   }
   return rec;
  });
  for(const group of groups.values()){
   if(group.length<2) continue;
   const first=JSON.stringify(group[0].ready);
   const identical=group.every(row=>JSON.stringify(row.ready)===first);
   const message=identical?"Repeated line":"Conflicting lines";
   const numbers=group.map(r=>r.n);
   for(const r of group){r.problems.unshift(message);r.peers=numbers;}
  }
  const counts={ready:0,review:0,parked:0};
  for(const r of records){
   r.status=r.parked?"parked":r.problems.length?"review":"ready";
   counts[r.status]++;
   if(r.status==="ready"){
     const c=r.normalized[3];
     totals.set(c,(totals.get(c)??0)+r.cents);
   }
  }
  return {records,counts,groups,totals};
 }
 function unsafe(value){return /^[\s\uFEFF\u200B-\u200F]*[=+\-@＝＋－＠]/u.test(value)||/^[\r\n\t]/.test(value);}
 function csv(rows,numeric=-1){
  const clean=(x,j,i)=>{
   let s=String(x);
   if(unsafe(s)&&!(i>0 && j===numeric && /^-?\d+\.\d{2}$/.test(s)))s="'"+s;
   return '"'+s.replaceAll('"','""')+'"';
  };
  return "\uFEFF"+rows.map((r,i)=>r.map((x,j)=>clean(x,j,i)).join(",")).join("\r\n")+"\r\n";
 }
 function cleaned(state,report){return csv([state.head,...report.records.filter(r=>r.status==="ready").map(r=>r.ready)],state.map[4]);}
 function journal(state,report){
  return csv([["Input record","Decision","Reason","Edited by reviewer",...state.head.map(h=>"Input / "+h),...state.head.map(h=>"Current / "+h)],
    ...report.records.map(r=>[r.n,r.status,r.parked?"Set aside by reviewer":r.problems.join(". ")||(r.changed?"Fields standardised":"Unchanged"),r.edited?"Yes":"No",...r.raw,...r.ready])]);
 }
 return {fields,demo,currencies,parse,mapping,make,inspect,amount,decimal,csv,cleaned,journal,unsafe};
})();
if(typeof module==="object"&&module.exports)module.exports=Check;
