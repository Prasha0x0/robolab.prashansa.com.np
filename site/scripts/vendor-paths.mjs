// Preserve the pinned module's code and its string offsets. Only the data
// section contains the compiler's source-location strings used in diagnostics.
export function relativeDiagnosticPaths(source) {
  return source.replace(/(["'])([A-Za-z0-9+/=]{150000,})\1/g,(quoted,quote,base64)=>{
    const bytes=Buffer.from(base64,'base64');
    if(!bytes.subarray(0,4).equals(Buffer.from([0,97,115,109])))return quoted;
    for(let cursor=8;cursor<bytes.length;) {
      const type=bytes[cursor++];
      let size=0,shift=0,byte;
      do {
        byte=bytes[cursor++];size+=(byte&127)*2**shift;shift+=7;
      } while(byte&128);
      const end=cursor+size;
      if(end>bytes.length)throw Error('Invalid WebAssembly section length');
      if(type===11) {
        const section=bytes.toString('latin1',cursor,end);
        // A relative label of identical byte length leaves source locations
        // readable while avoiding the compiler host's absolute home directory.
        for(const match of section.matchAll(/\/home\/[a-z0-9_-]+\/(?=(?:work|\.cargo)\/)/gi)) {
          const label='vendor'.padEnd(match[0].length-1,'_')+'/';
          bytes.write(label,cursor+match.index,label.length,'ascii');
        }
      }
      cursor=end;
    }
    if(!WebAssembly.validate(bytes))throw Error('Invalid packaged physics module');
    return quote+bytes.toString('base64')+quote;
  });
}
