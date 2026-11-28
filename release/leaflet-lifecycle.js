export function createLeafletMapLifecycle(leaflet){
  const activeMaps=new Set();
  leaflet?.Map?.addInitHook?.(function(){
    const map=this;
    activeMaps.add(map);
    map.once?.('unload',()=>activeMaps.delete(map));
  });
  return{
    disposeAll(){
      const maps=[...activeMaps];
      activeMaps.clear();
      for(const map of maps){
        try{map.stop?.()}catch{}
        try{map.remove?.()}catch{}
      }
      return maps.length;
    }
  };
}
