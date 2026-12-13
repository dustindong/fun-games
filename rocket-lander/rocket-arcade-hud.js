/* Reuse bitmap canvases and accessible text nodes instead of recreating them for every tick. */
const RocketArcadeHUD=(()=>{
 const selector=".value,.rank .score,.result-row strong",cache=new WeakMap();
 function set(node,value){
  if(!node||!node.matches(selector))return false;
  const match=/^([0-9:.,%#—+\/s°OT-]+)(.*)$/.exec(value);
  if(!match)return false;
  let entry=cache.get(node);
  if(entry&&entry.value===value&&entry.canvas.parentNode===node)return true;
  if(!entry){
   const canvas=document.createElement("canvas");canvas.className="arcade-number";canvas.setAttribute("aria-hidden","true");
   const actual=document.createElement("span");actual.className="arcade-sr";
   const suffix=document.createElement("span");suffix.className="arcade-suffix";
   entry={canvas,actual,suffix,value:null};
  }
  if(!RocketRender.drawDigits(entry.canvas,match[1]))return false;
  entry.actual.textContent=match[1];entry.suffix.textContent=match[2];entry.suffix.hidden=!match[2];
  if(entry.canvas.parentNode!==node)node.replaceChildren(entry.actual,entry.canvas,entry.suffix);
  entry.value=value;cache.set(node,entry);return true;
 }
 function paint(node){return set(node,node.textContent)}
 function refresh(){document.querySelectorAll(selector).forEach(paint)}
 window.addEventListener("rocket-art-ready",refresh);refresh();
 return {paint,set,refresh};
})();
