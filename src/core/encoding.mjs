export function encodeBase64(s){
  const bytes=new TextEncoder().encode(s);let chunks=[];
  for(let i=0;i<bytes.length;i+=16384) chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(chunks.join(''));
}
export function decodeBase64(s){
  const raw=s.replace(/[\t-\r ]/g,'');
  if(!/^[A-Za-z0-9+/]*={0,2}$/.test(raw)||raw.length%4===1||(raw.includes('=')&&raw.length%4!==0))throw Error('Base64 字符或填充无效');
  let bin;try{bin=atob(raw);}catch{throw Error('Base64 填充无效');}
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)));}catch{throw Error('解码结果不是有效的 UTF-8 文本');}
}
export function encodeUrl(s){try{return encodeURIComponent(s);}catch{throw Error('文本含有无效的 Unicode 字符');}}
export function decodeUrl(s){try{return decodeURIComponent(s);}catch{throw Error('URL 百分号编码或 UTF-8 文本无效');}}
