'use strict';
(function(root){
  const MB=1024*1024, PAGE_LIMIT=200;
  function assert(condition,message){if(!condition)throw Error(message)}
  function pageRange(input,total){
    assert(Number.isInteger(total)&&total>0,'This PDF has no pages.');
    const tokens=String(input).trim().split(',').map(v=>v.trim()),pages=[],seen=new Set();
    assert(tokens.length&&tokens[0],'Enter pages, for example 1-3, 5.');
    for(const token of tokens){
      const match=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);assert(match,'Invalid page selection: '+token);
      const start=Number(match[1]),end=match[2]?Number(match[2]):start;
      assert(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=1&&end>=start&&end<=total,'Choose page numbers between 1 and '+total+'.');
      for(let p=start;p<=end;p++){if(!seen.has(p-1)){seen.add(p-1);pages.push(p-1)}}
    }return pages;
  }
  async function loadPDF(bytes){
    try{return await PDFLib.PDFDocument.load(bytes)}
    catch(e){throw Error('This PDF could not be read. Check that it is not damaged or password-protected.')}
  }
  async function mergePDF(list){
    assert(list.length>=2,'Choose at least two PDF files.');
    const doc=await PDFLib.PDFDocument.create();
    for(const b of list){const src=await loadPDF(b);const pages=await doc.copyPages(src,src.getPageIndices());for(const p of pages)doc.addPage(p)}
    assert(doc.getPageCount()>0,'The selected PDFs have no pages.');
    return doc.save();
  }
  async function extractPDF(bytes,range){
    const source=await loadPDF(bytes),indices=pageRange(range,source.getPageCount()),doc=await PDFLib.PDFDocument.create();
    const pages=await doc.copyPages(source,indices);for(const p of pages)doc.addPage(p);return doc.save();
  }
  async function singlePagePDFs(bytes){
    const source=await loadPDF(bytes),total=source.getPageCount();assert(total>=1&&total<=PAGE_LIMIT,'Split into individual PDFs supports 1–200 pages.');
    const files=[];let combined=0;for(let i=0;i<total;i++){
      const doc=await PDFLib.PDFDocument.create();const [page]=await doc.copyPages(source,[i]);doc.addPage(page);const data=await doc.save();combined+=data.length;
      assert(combined<=150*MB,'The split files would be too large. Extract a smaller page range instead.');
      files.push({name:'page-'+String(i+1).padStart(String(total).length,'0')+'.pdf',data});
    }return files;
  }
  const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
  function crc32(data){let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
  function zipStore(files){
    // ZIP format, stored (uncompressed), with checked CRC-32 for each file.
    const encode=new TextEncoder(),pieces=[],central=[];let offset=0,centralSize=0;
    const view=(n)=>{const bytes=new Uint8Array(n);return [bytes,new DataView(bytes.buffer)]};
    for(const file of files){
      const data=file.data instanceof Uint8Array?file.data:new Uint8Array(file.data),name=encode.encode(file.name),crc=crc32(data);
      const [lh,l]=view(30);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);
      const [ch,c]=view(46);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
      pieces.push(lh,name,data);central.push(ch,name);offset+=lh.length+name.length+data.length;centralSize+=ch.length+name.length;
    }
    const [end,e]=view(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
    const output=new Uint8Array(offset+centralSize+22);let position=0;for(const part of [...pieces,...central,end]){output.set(part,position);position+=part.length}return output;
  }
  function wifiField(value){return String(value).replace(/([\\;,:"])/g,'\\$1')}
  function qrPayload(mode,fields){
    if(mode==='wifi'){
      const ssid=String(fields.ssid||'').trim(),security=String(fields.security||'WPA');assert(ssid,'Enter your Wi-Fi network name.');
      assert(['WPA','WEP','nopass'].includes(security),'Select a Wi-Fi security type.');
      if(security!=='nopass')assert(fields.password,'Enter the Wi-Fi password.');
      return 'WIFI:T:'+security+';S:'+wifiField(ssid)+';'+(security==='nopass'?'':'P:'+wifiField(fields.password)+';')+';';
    }
    if(mode==='email'){const mail=String(fields.address||'').trim();assert(/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(mail),'Enter a valid email address.');return 'mailto:'+mail+(fields.subject?'?subject='+encodeURIComponent(fields.subject):'')}
    const value=String(fields.payload||'');assert(value.trim(),'Enter a website URL or text.');return value;
  }
  function qrMatrix(value){
    const bytes=new TextEncoder().encode(value);assert(bytes.length>0&&bytes.length<=1000,'Enter up to 1,000 UTF-8 bytes of content.');
    const qr=new QRCodeCore(-1,0);qr.addData(Array.from(bytes,b=>String.fromCharCode(b)).join(''));qr.make();
    const n=qr.getModuleCount();return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>qr.isDark(y,x)));
  }
  function dimensions(originalW,originalH,width,height,preserve){
    assert(originalW>0&&originalH>0,'Choose an image first.');
    const w=Math.round(Number(width)),h=preserve?Math.max(1,Math.round(w*originalH/originalW)):Math.round(Number(height));
    assert(Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>=1&&h>=1&&w<=10000&&h<=10000&&w*h<=24000000,'Use dimensions between 1 and 10,000 px, with no more than 24 megapixels.');return {width:w,height:h};
  }
  function currencyFormat(cents,currency){return new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:'code'}).format(cents/100)}
  function cents(value,label,max=1e8){const n=Number(value);assert(Number.isFinite(n)&&n>=0&&n<=max,label+' is not valid.');return Math.round(n*100)}
  function totals(lines,taxRate){
    const tax=cents(taxRate,'Tax rate',100);
    let subtotal=0;const result=lines.map(line=>{
      const q=cents(line.qty,'Quantity',100000),u=cents(line.rate,'Rate',1000000);assert(q>0,'Quantity must be greater than zero.');
      const amount=Number((BigInt(q)*BigInt(u)+50n)/100n);subtotal+=amount;assert(Number.isSafeInteger(subtotal),'The document total is too large.');return {description:String(line.description||''),qty:q/100,rate:u,amount};
    });
    const taxAmount=Number((BigInt(subtotal)*BigInt(tax)+5000n)/10000n);return {lines:result,subtotal,tax:taxAmount,total:subtotal+taxAmount,taxRate:tax/100};
  }
  function niceSize(num){if(num<1024)return num+' B';if(num<MB)return (num/1024).toFixed(1)+' KB';return (num/MB).toFixed(2)+' MB'}
  function fileName(value,fallback){return (String(value||'').trim().replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90)||fallback)}
  function download(data,mime,name){
    const blob=data instanceof Blob?data:new Blob([data],{type:mime});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function canvasBlob(canvas,type,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('The image could not be encoded.')),type,quality))}
  root.NB=Object.freeze({MB,assert,pageRange,loadPDF,mergePDF,extractPDF,singlePagePDFs,zipStore,qrPayload,qrMatrix,dimensions,currencyFormat,totals,niceSize,fileName,download,canvasBlob});
})(globalThis);
