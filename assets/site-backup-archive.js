(()=>{"use strict";
const encoder=new TextEncoder(), decoder=new TextDecoder("utf-8",{fatal:true});
const MAX=64*1024*1024;
const allow=name=>name==="snapshot.json"||name==="README.txt"||name==="SHA256SUMS"||/^media\/photo-[0-9a-f-]{36}\.json$/.test(name);
const crcTable=new Uint32Array(256);
for(let i=0;i<256;i++){let n=i;for(let b=0;b<8;b++)n=(n>>>1)^((n&1)?0xedb88320:0);crcTable[i]=n>>>0;}
function crc(bytes){let a=0xffffffff;for(const b of bytes)a=(a>>>8)^crcTable[(a^b)&255];return(a^0xffffffff)>>>0;}
function pack(files){
 const data=[],central=[];let offset=0,centralSize=0;
 if(files.length>52)throw Error("too many files");
 for(const [name,text] of files){
  if(!allow(name))throw Error("name");
  const n=encoder.encode(name), b=encoder.encode(text), patch=crc(b);
  if(offset+b.length>MAX)throw Error("size");
  const local=new Uint8Array(30),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);
  l.setUint32(14,patch,true);l.setUint32(18,b.length,true);l.setUint32(22,b.length,true);l.setUint16(26,n.length,true);
  const center=new Uint8Array(46),c=new DataView(center.buffer);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);
  c.setUint32(16,patch,true);c.setUint32(20,b.length,true);c.setUint32(24,b.length,true);c.setUint16(28,n.length,true);c.setUint32(42,offset,true);
  data.push(local,n,b);central.push(center,n);centralSize+=center.length+n.length;offset+=local.length+n.length+b.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...data,...central,end],{type:"application/zip"});
}
async function inflate(bytes,size){
 if(typeof DecompressionStream!=="function")throw Error("unsupported");
 let r;try{r=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();}catch{throw Error("unsupported");}
 const out=new Uint8Array(size);let offset=0;
 for(;;){const {value,done}=await r.read();if(done)break;if(offset+value.byteLength>size){await r.cancel();throw Error("size");}out.set(value,offset);offset+=value.byteLength;}
 if(offset!==size)throw Error("size");return out;
}
async function read(file){
 if(!file.size||file.size>MAX)throw Error("size");
 if(/\.json$/i.test(file.name))return {snapshot:JSON.parse(await file.text()),media:new Map()};
 const buf=await file.arrayBuffer(),v=new DataView(buf),b=new Uint8Array(buf);let end=buf.byteLength-22;
 if(end<0)throw Error("zip");
 while(end>=Math.max(0,buf.byteLength-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
 if(end<0||end<buf.byteLength-65557||v.getUint32(end,true)!==0x06054b50)throw Error("zip");
 const n=v.getUint16(end+10,true),offset=v.getUint32(end+16,true),centralSize=v.getUint32(end+12,true);
 if(n>52||offset+centralSize>end||v.getUint16(end+4,true)||v.getUint16(end+6,true)||v.getUint16(end+8,true)!==n)throw Error("zip");
 const result=new Map(),seen=new Set();let pos=offset,total=0;
 for(let i=0;i<n;i++){
  if(pos+46>end||v.getUint32(pos,true)!==0x02014b50)throw Error("zip");
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),hash=v.getUint32(pos+16,true),packed=v.getUint32(pos+20,true),size=v.getUint32(pos+24,true);
  const nl=v.getUint16(pos+28,true),ex=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),start=v.getUint32(pos+42,true);
  if(pos+46+nl+ex+cl>end||flags&1||start+30>offset)throw Error("zip");
  const name=decoder.decode(b.subarray(pos+46,pos+46+nl));pos+=46+nl+ex+cl;
  if(!allow(name)||seen.has(name))throw Error("name");seen.add(name);
  const cap=name==="snapshot.json"?8*1024*1024:name.startsWith("media/")?1200000:50000;
  total+=size;if(size>cap||total>MAX)throw Error("size");
  if(v.getUint32(start,true)!==0x04034b50)throw Error("zip");
  const at=start+30+v.getUint16(start+26,true)+v.getUint16(start+28,true);
  if(at+packed>offset||!([0,8].includes(method)))throw Error("zip");
  const z=b.subarray(at,at+packed);const content=method===0?z:await inflate(z,size);
  if(content.length!==size||crc(content)!==hash)throw Error("checksum");
  if(name==="snapshot.json"||name.startsWith("media/"))result.set(name,JSON.parse(decoder.decode(content)));
 }
 const snapshot=result.get("snapshot.json");if(!snapshot)throw Error("format");
 const media=new Map();for(const [name,item] of result)if(name.startsWith("media/")){
  const id=name.slice(6,-5);
  if(id!==item?.id||typeof item.jpeg!=="string"||typeof item.thumb!=="string")throw Error("format");
  media.set(id,item);
 }
 return {snapshot,media};
}
window.freemanArchive={pack,read};
})();