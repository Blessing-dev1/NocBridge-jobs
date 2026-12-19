'use strict';
(function(root){
 const $=id=>document.getElementById(id),trim=v=>String(v||'').trim();
 const text=(style,value)=>({style,text:trim(value)});
 function blocks(kind,data){
  const name=trim(data.name),contact=[data.email,data.phone,data.location,data.portfolio].map(trim).filter(Boolean).join(' | '),all=[];
  if(name)all.push(text('name',name));if(contact)all.push(text('contact',contact));
  if(kind==='resume'){
   for(const [heading,key] of [['Professional summary','summary'],['Experience','experience'],['Education','education'],['Skills','skills'],['Projects & certifications','projects']])if(trim(data[key]))all.push(text('section',heading),text('paragraph',data[key]))
  }else{
   const date=trim(data.date);if(date)all.push(text('paragraph',date));if(trim(data.company))all.push(text('paragraph',data.company));if(trim(data.role))all.push(text('paragraph','Re: '+data.role));
   all.push(text('paragraph','Dear '+(trim(data.recipient)||'Hiring Manager')+','));
   for(const k of ['opening','body','closing'])if(trim(data[k]))all.push(text('paragraph',data[k]));
   all.push(text('paragraph','Sincerely,'+(name?'\n'+name:'')))
  }
  return all
 }
 function xml(value){return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
 function wordBytes(items){
  const encode=new TextEncoder();const files={};
  files['[Content_Types].xml']='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  files['_rels/.rels']='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const body=items.map(b=>{const heading=b.style==='section',name=b.style==='name',size=name?36:heading?24:22,spacing=heading?180:100;return '<w:p><w:pPr><w:spacing w:before="'+spacing+'" w:after="60"/>'+(heading?'<w:keepNext/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="'+size+'"/>'+(heading||name?'<w:b/>':'')+'</w:rPr>'+b.text.split('\n').map((s,i)=>(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+xml(s)+'</w:t>').join('')+'</w:r></w:p>'}).join('');
  files['word/document.xml']='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr></w:body></w:document>';
  return NB.zipStore(Object.entries(files).map(([name,content])=>({name,data:encode.encode(content)})))
 }
 async function pdfBytes(items){
  const {PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const W=612,H=792,margin=48,max=W-2*margin;let page,y;
  function next(){page=doc.addPage([W,H]);y=H-margin}
  function wrap(line,font,size){const lines=[];let current='';for(const word of line.split(/\s+/)){if(!word)continue;const candidate=current?current+' '+word:word;if(font.widthOfTextAtSize(candidate,size)<=max){current=candidate;continue}if(current){lines.push(current);current=''}for(const char of [...word]){if(current&&font.widthOfTextAtSize(current+char,size)>max){lines.push(current);current=''}current+=char}}lines.push(current);return lines}
  next();
  for(const b of items){const heading=b.style==='section',name=b.style==='name',font=heading||name?bold:regular,size=name?22:heading?12:11,leading=size*1.38;
   let lines;try{lines=b.text.split('\n').flatMap(line=>wrap(line,font,size))}catch(e){throw Error('This PDF font cannot represent some characters. Use Word download or Print → Save as PDF to preserve all text.')}
   y-=heading?13:5;if(heading&&y<margin+leading*3)next();
   for(const line of lines){if(y<margin+leading)next();try{page.drawText(line,{x:margin,y:y-size,font,size,color:heading?rgb(.07,.22,.27):rgb(.1,.14,.18)})}catch(e){throw Error('Some characters are not supported by the PDF font. Use Word or Print → Save as PDF.')}y-=leading}if(heading){page.drawLine({start:{x:margin,y:y-2},end:{x:W-margin,y:y-2},thickness:.5,color:rgb(.7,.77,.8)});y-=7}else y-=5
  }
  return doc.save()
 }
 root.CareerDocs={blocks,wordBytes,pdfBytes};
 if(typeof document==='undefined')return;
 document.addEventListener('DOMContentLoaded',()=>{const form=$('doc-form');if(!form)return;const kind=form.dataset.kind,preview=$('document-preview'),msg=$('doc-status');const draft=Career.state.drafts[kind];
  if(draft)Career.fillForm(form,draft);else {Career.fillForm(form,Career.state.profile);if(kind==='letter'&&!form.elements.date.value)form.elements.date.value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)}
  function data(){return Career.readForm(form)}
  function render(){const items=blocks(kind,data());preview.replaceChildren();if(!items.length){const p=document.createElement('p');p.className='muted';p.textContent='Fill in your details to preview your document.';preview.append(p)}for(const b of items){const n=document.createElement(b.style==='name'?'h2':b.style==='section'?'h3':'p');n.className='doc-'+b.style;n.textContent=b.text;preview.append(n)}}
  form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());
  $('use-profile').addEventListener('click',()=>{Career.fillForm(form,Career.state.profile);render();msg.textContent='Saved profile details loaded.'});
  $('save-draft').addEventListener('click',()=>{Career.state.drafts[kind]=data();msg.textContent=Career.save()?'Draft saved on this device.':'Draft saved for this session only.'});
  $('reset-draft').addEventListener('click',()=>{if(confirm('Clear the document and remove its saved draft?')){form.reset();delete Career.state.drafts[kind];Career.save();render();msg.textContent='Draft cleared.'}});
  if($('letter-outline'))$('letter-outline').addEventListener('click',()=>{const d=data();if(d.opening||d.body||d.closing){if(!confirm('Replace the current paragraphs with an editable writing outline?'))return}form.elements.opening.value='I am interested in the '+(d.role||'[role]')+' position at '+(d.company||'[company]')+'. [Explain why this role interests you.]';form.elements.body.value='[Describe one or two relevant achievements, including the skills and results that connect your experience to the role.]';form.elements.closing.value='Thank you for considering my application. I would welcome the opportunity to discuss how my experience can contribute to your team.';render()});
  async function download(type){const d=data();if(!trim(d.name)){msg.textContent='Enter your full name before downloading.';form.elements.name.focus();return}if(!form.reportValidity())return;const b=$(type);b.disabled=true;msg.textContent='Preparing your file…';try{const items=blocks(kind,d),base=NB.fileName(d.name,'career')+'-'+(kind==='resume'?'resume':'cover-letter');if(type==='pdf'){NB.download(await pdfBytes(items),'application/pdf',base+'.pdf')}else NB.download(wordBytes(items),'application/vnd.openxmlformats-officedocument.wordprocessingml.document',base+'.docx');msg.textContent='Your '+(type==='pdf'?'PDF':'Word')+' file is ready.'}catch(e){msg.textContent=e.message||'Could not generate the file.'}finally{b.disabled=false}}
  $('pdf').addEventListener('click',()=>download('pdf'));$('docx').addEventListener('click',()=>download('docx'));$('print').addEventListener('click',()=>window.print());render()
 })
})(globalThis);
