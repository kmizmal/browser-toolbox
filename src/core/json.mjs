function check(s) {
  if(typeof s!=='string') throw Error('请输入 JSON 文本');
  try { JSON.parse(s); } catch(e) { throw Error('JSON 格式无效：'+e.message); }
}
export function validateJson(s){check(s);return true;}
function render(s,n){
  check(s);
  const tokens=s.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g);
  if(!n)return tokens.join('');
  let depth=0,out=[];
  const nl=()=> '\n'+' '.repeat(depth*n);
  tokens.forEach((v,i)=>{
    const prev=tokens[i-1];
    if(v==='{'||v==='['){out.push(v);depth++;if(tokens[i+1]!=='}'&&tokens[i+1]!==']')out.push(nl());}
    else if(v==='}'||v===']'){depth--;if(prev!=='{'&&prev!=='[')out.push(nl());out.push(v);}
    else if(v===',')out.push(v,nl());
    else if(v===':')out.push(': ');
    else out.push(v);
  });
  return out.join('');
}
export function formatJson(s,indent=2){if(![2,4].includes(indent))throw Error('缩进请选择 2 或 4 个空格');return render(s,indent);}
export function minifyJson(s){return render(s,0);}
