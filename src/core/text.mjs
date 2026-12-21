export function countText(s){
  let characters=0,nonWhitespace=0,symbols=0;
  for(const c of s){characters++; if(!/\s/u.test(c))nonWhitespace++; if(/[\p{P}\p{S}]/u.test(c))symbols++;}
  return {characters,nonWhitespace,symbols,lines:s.length?1+(s.match(/\r\n|\r|\n/g)||[]).length:0};
}
