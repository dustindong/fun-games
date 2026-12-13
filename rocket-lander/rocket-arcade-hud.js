/* Bitmap numeric displays. Keep the real text for accessibility and controller comparisons. */
const RocketArcadeHUD=(()=>{
 const selector=".value,.rank .score,.result-row strong";
 function paint(node){
  if(!node||!node.matches(selector))return;
  const value=node.textContent;
  if(node.dataset.arcadeValue===value&&node.querySelector(".arcade-number"))return;
  const match=/^([0-9:.,%#—+\/s°OT-]+)(.*)$/.exec(value);
  if(!match)return;
  const canvas=document.createElement("canvas");canvas.className="arcade-number";canvas.setAttribute("aria-hidden","true");
  if(!RocketRender.drawDigits(canvas,match[1]))return;
  const actual=document.createElement("span");actual.className="arcade-sr";actual.textContent=match[1];
  node.replaceChildren(actual,canvas);
  if(match[2]){const suffix=document.createElement("span");suffix.className="arcade-suffix";suffix.textContent=match[2];node.append(suffix)}
  node.dataset.arcadeValue=value;
 }
 function refresh(){document.querySelectorAll(selector).forEach(paint)}
 window.addEventListener("rocket-art-ready",refresh);
 refresh();
 return {paint,refresh};
})();
