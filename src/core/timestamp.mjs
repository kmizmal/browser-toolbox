function setup(unit,zone){
  if(!['seconds','milliseconds'].includes(unit))throw Error('时间戳单位无效');
  if(!['UTC','local'].includes(zone))throw Error('时区无效');
}
function fields(d,zone){
  const prefix=zone==='UTC'?'getUTC':'get';
  return ['FullYear','Month','Date','Hours','Minutes','Seconds','Milliseconds'].map((name,i)=>d[prefix+name]()+(i===1?1:0));
}
function stamp(raw,unit){
  const s=String(raw).trim(), m=/^([+-]?)(\d+)(?:\.(\d{1,3}))?$/.exec(s);
  if(!m||(unit==='milliseconds'&&m[3]))throw Error('请输入整数毫秒或最多三位小数的秒');
  const digits=m[2].replace(/^0+/,'')||'0';
  if(digits.length>16)throw Error('时间戳超出范围');
  let ms=BigInt(digits)*(unit==='seconds'?1000n:1n)+BigInt((m[3]||'').padEnd(3,'0'));
  if(m[1]==='-')ms=-ms;
  if(ms>8640000000000000n||ms< -8640000000000000n)throw Error('时间戳超出范围');
  return Number(ms);
}
export function timestampToDate(input,unit='seconds',zone='UTC'){
  setup(unit,zone);const a=fields(new Date(stamp(input,unit)),zone);
  if(a[0]<0||a[0]>9999)throw Error('年份须在 0000 至 9999 之间');
  const [y,m,d,h,min,sec,ms]=a.map((v,i)=>String(v).padStart(i===0?4:i===6?3:2,'0'));
  return y+'-'+m+'-'+d+' '+h+':'+min+':'+sec+'.'+ms;
}
export function dateToTimestamp(input,unit='seconds',zone='UTC'){
  setup(unit,zone);
  const a=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(String(input).trim());
  if(!a)throw Error('请输入 YYYY-MM-DD HH:mm[:ss[.SSS]] 格式的日期');
  const args=[...a.slice(1,7).map(v=>Number(v||0)),Number((a[7]||'').padEnd(3,'0'))];
  const [y,m,day,h,min,sec,ms]=args;
  // ISO construction avoids the 1900 adjustment of the numeric Date constructor.
  const iso=a[1]+'-'+a[2]+'-'+a[3]+'T'+a[4]+':'+a[5]+':'+(a[6]||'00')+'.'+String(ms).padStart(3,'0')+(zone==='UTC'?'Z':'');
  const date=new Date(iso);
  if(!Number.isFinite(date.getTime())||!fields(date,zone).every((v,i)=>v===args[i]))throw Error('无效日期或该本地时间不存在');
  const n=BigInt(date.getTime());
  if(unit==='milliseconds')return String(n);
  const abs=n<0n?-n:n, frac=String(abs%1000n).padStart(3,'0').replace(/0+$/,'');
  return (n<0n?'-':'')+String(abs/1000n)+(frac?'.'+frac:'');
}
